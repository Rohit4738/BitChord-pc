import { describe, expect, it } from 'vitest';
import type { DiscordPresenceOptions } from '@bitchord/shared/bridge';
import { buildRpcActivity, decodeIpcFrames, encodeIpcFrame } from './discordRpc';

const DEFAULT_OPTIONS: DiscordPresenceOptions = {
  activityType: 'listening',
  status: 'online',
  activityName: 'BitChord',
  useDetails: true,
  button1Visible: true,
  button1Text: 'Listen on YouTube Music',
  button2Visible: true,
  button2Text: 'Visit BitChord',
};

describe('discordRpc', () => {
  it('encodes and decodes binary Discord IPC frames including split chunks', () => {
    const a = encodeIpcFrame(0, { v: 1, client_id: '123' });
    const b = encodeIpcFrame(1, { cmd: 'SET_ACTIVITY' });
    const combined = Buffer.concat([a, b]);
    const part1 = combined.subarray(0, a.length + 5);
    const part2 = combined.subarray(a.length + 5);

    const step1 = decodeIpcFrames(part1);
    expect(step1.frames).toEqual([{ opcode: 0, data: { v: 1, client_id: '123' } }]);
    expect(step1.rest.length).toBe(5);

    const step2 = decodeIpcFrames(Buffer.concat([step1.rest, part2]));
    expect(step2.frames).toEqual([{ opcode: 1, data: { cmd: 'SET_ACTIVITY' } }]);
    expect(step2.rest.length).toBe(0);
  });

  it('builds a Listening activity with song name, part, cover art, session elapsed timer, and buttons', () => {
    const activity = buildRpcActivity(
      {
        videoId: 'dQw4w9WgXcQ',
        title: 'Last Surprise',
        artist: 'Lyn',
        album: 'Persona 5',
        artworkUrl: 'https://example.com/art.jpg',
        positionMs: 30_000,
        durationMs: 210_000,
        playbackRate: 1,
        partLabel: 'Best Part',
        sessionStartedAt: 950_000,
      },
      { ...DEFAULT_OPTIONS, button1Visible: true, button2Visible: true },
      1_000_000,
    );

    expect(activity.type).toBe(2);
    expect(activity.details).toBe('Last Surprise');
    expect(activity.state).toBe('Lyn · Best Part');
    expect(activity.timestamps).toEqual({ start: 950_000 });
    expect(activity.assets).toEqual({
      large_image: 'https://example.com/art.jpg',
      large_text: 'Last Surprise · Persona 5',
    });
    expect(activity.buttons).toHaveLength(2);
  });

  it('omits invalid YouTube watch button URL for local offline tracks', () => {
    const activity = buildRpcActivity(
      {
        videoId: 'local-abc123',
        title: 'My Track',
        artist: 'Local Artist',
        album: null,
        artworkUrl: null,
        positionMs: 0,
        durationMs: 120_000,
        playbackRate: 1.5,
      },
      { ...DEFAULT_OPTIONS, button1Visible: true, button2Visible: true },
      100_000,
    );

    expect(activity.details).toBe('My Track [1.50x]');
    expect(activity.buttons).toEqual([{ label: 'Visit BitChord', url: 'https://github.com/Rohit4738/BitChord-pc' }]);
  });
});
