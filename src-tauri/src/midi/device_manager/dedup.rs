const DEDUP_INTERVAL_MS: u128 = 5;
const DEDUP_CACHE_SIZE: usize = 32;
struct CachedMessage {
    data: Vec<u8>,
    timestamp_ms: u128,
}
pub(super) struct MidiDedup {
    cache: Vec<CachedMessage>,
    index: usize,
}
impl MidiDedup {
    pub(super) fn new() -> Self {
        Self {
            cache: Vec::with_capacity(DEDUP_CACHE_SIZE),
            index: 0,
        }
    }
    pub(super) fn is_duplicate(&mut self, message: &[u8], timestamp_ms: u128) -> bool {
        for cached in &self.cache {
            if timestamp_ms.abs_diff(cached.timestamp_ms) <= DEDUP_INTERVAL_MS
                && cached.data.len() == message.len()
                && cached.data == message
            {
                return true;
            }
        }
        if self.cache.len() < DEDUP_CACHE_SIZE {
            self.cache.push(CachedMessage {
                data: message.to_vec(),
                timestamp_ms,
            });
        } else {
            self.cache[self.index % DEDUP_CACHE_SIZE] = CachedMessage {
                data: message.to_vec(),
                timestamp_ms,
            };
            self.index += 1;
        }
        false
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn detects_duplicate_within_window() {
        let mut d = MidiDedup::new();
        assert!(!d.is_duplicate(&[0x90, 60, 100], 1_000));
        assert!(d.is_duplicate(&[0x90, 60, 100], 1_002));
    }
    #[test]
    fn expires_after_window() {
        let mut d = MidiDedup::new();
        assert!(!d.is_duplicate(&[0x90, 60, 100], 1_000));
        assert!(!d.is_duplicate(&[0x90, 60, 100], 1_000 + DEDUP_INTERVAL_MS + 1));
    }
    #[test]
    fn different_content_not_duplicate() {
        let mut d = MidiDedup::new();
        assert!(!d.is_duplicate(&[0x90, 60, 100], 1_000));
        assert!(!d.is_duplicate(&[0x90, 61, 100], 1_001));
    }
    #[test]
    fn ring_buffer_overwrites_old_entries() {
        let mut d = MidiDedup::new();
        for i in 0..DEDUP_CACHE_SIZE {
            assert!(!d.is_duplicate(&[i as u8], 100 * i as u128));
        }
        assert!(!d.is_duplicate(&[0xFF], 10_000));
        assert!(d.is_duplicate(&[0xFF], 10_001));
    }
}
