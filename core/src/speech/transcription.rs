//! Splits microphone audio into bounded speech segments and transcribes them in order.

use std::path::Path;
use std::sync::mpsc::Receiver;

use sherpa_onnx::{
    LinearResampler, OfflineRecognizer, SileroVadModelConfig, VadModelConfig, VoiceActivityDetector,
};

use super::{ListeningEvent, Transcript, transcribe};
use crate::apple_bridge::detect_language;

/// Silero VAD only accepts 16 kHz, so the worker resamples the microphone to this rate.
pub(super) const SAMPLE_RATE: i32 = 16_000;
/// Silero VAD's window size at 16 kHz (32 ms).
const VAD_WINDOW: usize = 512;
/// Longest speech segment (15 s). Silero's `max_speech_duration` only makes the VAD split more
/// eagerly; continuous speech, or a TV in the background, can still extend a segment indefinitely,
/// so the worker cuts it here. Bounds both the wait for a transcript and its decode cost.
pub(super) const MAX_SEGMENT_SAMPLES: usize = 15 * SAMPLE_RATE as usize;

/// Feeds the audio to the VAD and sends the transcript of each finished speech segment, with its
/// detected language, cutting segments at `max_segment_samples`. Also reports when speech starts
/// and when everything heard has been transcribed. Runs until the audio channel closes, then
/// flushes the VAD so trailing speech is transcribed too.
pub(super) fn run(
    chunks: Receiver<Vec<f32>>,
    resampler: Option<LinearResampler>,
    vad: &VoiceActivityDetector,
    recognizer: &OfflineRecognizer,
    mut on_event: impl FnMut(ListeningEvent) -> Result<(), String>,
    max_segment_samples: usize,
) -> Result<(), String> {
    // 16 kHz samples that don't fill a VAD window yet.
    let mut pending = Vec::new();
    // Samples fed while the VAD has been extending its current speech segment.
    let mut segment_samples = 0;
    let mut heard_audio = false;
    // Whether the frontend was last told that speech started (true) or ended (false).
    let mut reported_speech = false;

    for chunk in chunks {
        heard_audio |= chunk.iter().any(|&sample| sample != 0.0);
        match &resampler {
            Some(resampler) => pending.extend(resampler.resample(&chunk, false)),
            None => pending.extend(chunk),
        }
        let full_windows = pending.len() - pending.len() % VAD_WINDOW;
        for window in pending[..full_windows].chunks_exact(VAD_WINDOW) {
            vad.accept_waveform(window);
            segment_samples = if vad.detected() {
                segment_samples + VAD_WINDOW
            } else {
                0
            };
            if segment_samples >= max_segment_samples {
                // Flushing mid-speech leaves the VAD inconsistent: a pause shortly after yields a
                // negative-length segment. Send the cut segment, then reset so the next starts
                // cleanly (reset also drops queued segments, hence sending first).
                vad.flush();
                send_finished_segments(vad, recognizer, &mut on_event)?;
                vad.reset();
                segment_samples = 0;
            }
        }
        pending.drain(..full_windows);
        send_finished_segments(vad, recognizer, &mut on_event)?;
        // After sending, nothing is queued, so "not detected" means everything is transcribed.
        report_speech(vad.detected(), &mut reported_speech, &mut on_event)?;
    }

    vad.flush();
    send_finished_segments(vad, recognizer, &mut on_event)?;
    report_speech(false, &mut reported_speech, &mut on_event)?;

    // CoreAudio doesn't report a denied microphone; it delivers silence instead.
    if !heard_audio {
        return Err(
            "No audio was captured. Allow microphone access in System Settings → \
                    Privacy & Security → Microphone, then try again."
                .into(),
        );
    }
    Ok(())
}

/// Transcribes and sends every speech segment the VAD has finished, oldest first.
fn send_finished_segments(
    vad: &VoiceActivityDetector,
    recognizer: &OfflineRecognizer,
    on_event: &mut impl FnMut(ListeningEvent) -> Result<(), String>,
) -> Result<(), String> {
    while let Some(segment) = vad.front() {
        let text = transcribe(recognizer, SAMPLE_RATE, segment.samples())?;
        vad.pop();
        if !text.is_empty() {
            let language = detect_language(&text);
            on_event(ListeningEvent::Transcript(Transcript { language, text }))?;
        }
    }
    Ok(())
}

/// Sends `SpeechStarted` or `SpeechEnded` when `speech` differs from what was last reported.
fn report_speech(
    speech: bool,
    reported_speech: &mut bool,
    on_event: &mut impl FnMut(ListeningEvent) -> Result<(), String>,
) -> Result<(), String> {
    if speech == *reported_speech {
        return Ok(());
    }
    *reported_speech = speech;
    on_event(if speech {
        ListeningEvent::SpeechStarted
    } else {
        ListeningEvent::SpeechEnded
    })
}

/// Loads a Silero VAD for one session; it keeps state between windows, so it isn't shared.
pub(super) fn load_vad(model: &Path) -> Result<VoiceActivityDetector, String> {
    if !model.is_file() {
        return Err(format!("VAD model file is missing: {}", model.display()));
    }
    let config = VadModelConfig {
        silero_vad: SileroVadModelConfig {
            model: Some(model.to_string_lossy().into_owned()),
            threshold: 0.5,
            // The pause that ends a segment. Upstream examples use 0.1 s, which splits sentences
            // too eagerly; raise this if sentences get cut into clauses.
            min_silence_duration: 0.3,
            min_speech_duration: 0.25,
            window_size: VAD_WINDOW as i32,
            // Past this, the VAD ends the segment at the first 0.1 s dip in speech. Not a hard
            // limit; see MAX_SEGMENT_SAMPLES.
            max_speech_duration: 8.0,
        },
        sample_rate: SAMPLE_RATE,
        num_threads: 1,
        ..Default::default()
    };
    // Holds the audio of the segment in progress, which MAX_SEGMENT_SAMPLES keeps well below this.
    VoiceActivityDetector::create(&config, 30.0)
        .ok_or_else(|| format!("Couldn't load the VAD model from {}", model.display()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::apple_bridge::Language;
    use crate::speech::{MODEL_DIR, load_recognizer};
    use std::path::PathBuf;
    use std::sync::mpsc;

    /// The models that `scripts/fetch-models.sh` downloads, which the app bundles as resources.
    fn models_dir() -> PathBuf {
        Path::new(env!("CARGO_MANIFEST_DIR")).join("models")
    }

    fn model_dir() -> PathBuf {
        models_dir().join(MODEL_DIR)
    }

    fn read_test_wav(name: &str) -> sherpa_onnx::Wave {
        let path = model_dir().join("test_wavs").join(name);
        sherpa_onnx::Wave::read(path.to_str().unwrap()).unwrap()
    }

    /// Runs the session worker over `audio`, delivered in 10 ms chunks as CoreAudio does, and
    /// returns the events it sent.
    fn run_worker(
        audio: &[f32],
        sample_rate: i32,
        max_segment_samples: usize,
    ) -> Result<Vec<ListeningEvent>, String> {
        let recognizer = load_recognizer(&model_dir()).unwrap();
        let vad = load_vad(&models_dir().join("silero_vad.onnx")).unwrap();
        let resampler = (sample_rate != SAMPLE_RATE)
            .then(|| LinearResampler::create(sample_rate, SAMPLE_RATE).unwrap());
        let (sender, chunks) = mpsc::channel();
        for chunk in audio.chunks(sample_rate as usize / 100) {
            sender.send(chunk.to_vec()).unwrap();
        }
        drop(sender);
        let mut events = Vec::new();

        run(
            chunks,
            resampler,
            &vad,
            &recognizer,
            |event| {
                events.push(event);
                Ok(())
            },
            max_segment_samples,
        )?;
        Ok(events)
    }

    fn transcripts(events: &[ListeningEvent]) -> Vec<&Transcript> {
        events
            .iter()
            .filter_map(|event| match event {
                ListeningEvent::Transcript(transcript) => Some(transcript),
                _ => None,
            })
            .collect()
    }

    fn kinds(events: &[ListeningEvent]) -> Vec<&'static str> {
        events
            .iter()
            .map(|event| match event {
                ListeningEvent::SpeechStarted => "speechStarted",
                ListeningEvent::Transcript(_) => "transcript",
                ListeningEvent::SpeechEnded => "speechEnded",
            })
            .collect()
    }

    /// Streams two utterances, each after a pause, at 48 kHz like a typical microphone, and closes
    /// the audio right after the second one, without trailing silence.
    #[test]
    fn transcribes_each_segment_in_order_including_trailing_speech() {
        let first = read_test_wav("2.wav");
        let second = read_test_wav("1.wav");
        let pause = vec![0.0; first.sample_rate() as usize];
        let audio_16k = [&pause, first.samples(), &pause, second.samples()].concat();
        let audio_48k = LinearResampler::create(16_000, 48_000)
            .unwrap()
            .resample(&audio_16k, true);

        let events = run_worker(&audio_48k, 48_000, MAX_SEGMENT_SAMPLES).unwrap();
        let transcripts = transcripts(&events);

        // Punctuation can differ slightly from decoding each file whole, so check the endings.
        assert_eq!(transcripts.len(), 2, "{transcripts:?}");
        assert!(
            transcripts[0].text.ends_with("frequently 频繁的。"),
            "{transcripts:?}"
        );
        assert!(
            transcripts[1].text.ends_with("什么意思啊？"),
            "{transcripts:?}"
        );
        let languages: Vec<_> = transcripts.iter().map(|t| t.language).collect();
        assert_eq!(
            languages,
            [
                Some(Language::SimplifiedChinese),
                Some(Language::SimplifiedChinese)
            ],
            "{transcripts:?}"
        );
        // Each segment's transcript arrives between its start and end of speech.
        assert_eq!(
            kinds(&events),
            [
                "speechStarted",
                "transcript",
                "speechEnded",
                "speechStarted",
                "transcript",
                "speechEnded"
            ],
            "{events:?}"
        );
    }

    /// Cutting a segment mid-speech once left the VAD producing an empty segment, whose decode
    /// aborted the process.
    #[test]
    fn cuts_speech_without_pauses_at_the_segment_cap() {
        let audio: Vec<f32> = ["0.wav", "3.wav", "2.wav", "1.wav"]
            .into_iter()
            .flat_map(|name| read_test_wav(name).samples().to_vec())
            .collect();
        let two_seconds = 2 * SAMPLE_RATE as usize;

        let uncut_events = run_worker(&audio, SAMPLE_RATE, MAX_SEGMENT_SAMPLES).unwrap();
        let cut_events = run_worker(&audio, SAMPLE_RATE, two_seconds).unwrap();
        let (uncut, cut) = (transcripts(&uncut_events), transcripts(&cut_events));

        assert!(cut.len() > uncut.len(), "{uncut:?}\n{cut:?}");
        assert!(
            cut.last().unwrap().text.ends_with("什么意思啊？"),
            "{cut:?}"
        );
        // Cutting and resetting the VAD still ends every start of speech, in turn.
        let speech_kinds: Vec<_> = kinds(&cut_events)
            .into_iter()
            .filter(|kind| *kind != "transcript")
            .collect();
        assert!(
            speech_kinds
                .chunks(2)
                .all(|pair| pair == ["speechStarted", "speechEnded"]),
            "{cut_events:?}"
        );
    }

    #[test]
    fn reports_silence_as_a_microphone_access_error() {
        let silence = vec![0.0; SAMPLE_RATE as usize];

        let error = run_worker(&silence, SAMPLE_RATE, MAX_SEGMENT_SAMPLES).unwrap_err();

        assert!(error.starts_with("No audio was captured."));
    }
}
