import { describe, expect, it } from 'vitest';
import { md5Hex } from './md5';
import { buildListenBrainzPayload, signLastFmParams } from './scrobble';

describe('scrobbling', () => {
  it('computes RFC 1321 MD5 test vectors accurately', () => {
    expect(md5Hex('')).toBe('d41d8cd98f00b204e9800998ecf8427e');
    expect(md5Hex('abc')).toBe('900150983cd24fb0d6963f7d28e17f72');
    expect(md5Hex('message digest')).toBe('f96b697d7cb7938d525a2f31aaf161d0');
  });

  it('builds canonical Last.fm api_sig sorting keys alphabetically and excluding format', () => {
    const sig = signLastFmParams(
      {
        track: 'Believe',
        api_key: 'testkey',
        artist: 'Cher',
        method: 'track.updateNowPlaying',
        format: 'json',
      },
      'secret',
    );
    expect(sig).toBe(md5Hex('api_keytestkeyartistChermethodtrack.updateNowPlayingtrackBelievesecret'));
  });

  it('builds ListenBrainz playing_now and single listen payloads', () => {
    const nowPlaying = buildListenBrainzPayload('playing_now', {
      videoId: 'v1',
      title: 'Intro',
      artist: 'The xx, Guest',
      album: 'xx',
      durationSec: 128,
    });
    expect(nowPlaying.listen_type).toBe('playing_now');
    expect(nowPlaying.payload[0]).toMatchObject({
      track_metadata: {
        artist_name: 'The xx',
        track_name: 'Intro',
        release_name: 'xx',
      },
    });

    const single = buildListenBrainzPayload(
      'single',
      { videoId: 'v1', title: 'Intro', artist: 'The xx' },
      1_700_000_000,
    );
    expect(single.payload[0]).toMatchObject({ listened_at: 1_700_000_000 });
  });
});
