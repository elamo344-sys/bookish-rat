# Audiobook player requirements

## Accepted design

- Keep the Ink & Whiskers look and visual hierarchy while making the player feel closer to a dedicated audiobook app.
- Show cover art, title, author, listening progress, custom playback controls, speed, sleep timer, bookmarks, and a track or chapter panel.
- Back skips 10 seconds; forward skips 10 seconds. Skipping and seeking record the new playback position.
- If a local audio file contains usable chapter metadata, show the current chapter and a list with chapter titles and start times. Selecting a chapter seeks to it. Files without chapter metadata show a single track.
- Read chapters from local MP3, M4B/M4A, and other supported metadata formats using `music-metadata` with `includeChapters`; playback must not wait for parsing.
- Derive the player's background palette from the displayed cover. Use a darkened pair of cover colors near the top and fade to near black at the bottom. Keep controls legible. Use a dark default when there is no cover or browser security blocks pixel access.
- Beneath the scrubber, keep elapsed time at the left edge and remaining time at the right edge. Center a full `hh:mm:ss/hh:mm:ss` elapsed/total display. For example, `0:33   00:00:33/00:00:45   −0:11`.
- Support English and Spanish UI text.

## Verification completed on hosted dev

- Synthetic 45-second M4B with three chapters displayed titles, times, and chapter seeking correctly. MP3 chapter metadata was also parsed locally.
- The 10-second back button moved playback from 0:15 to 0:05. An unchaptered WAV retained the single-track fallback.
- A synthetic orange, cream, and black cover produced sampled backdrop colors and the player faded to near black. The visible controls remained legible.
- The final timer layout showed `0:33` at the left edge, `00:00:33/00:00:45` centered, and `−0:11` at the right edge.

## Review points

- Test a long audiobook duration (hours) at a narrow mobile width; the centered string is longer than the 45-second fixture.
- Test real remote covers from providers with and without CORS. A blocked image should use the default gradient without breaking playback.
- Check the new branch against the deployed dev build before merging, since the hosted dev checkout contains additional uncommitted changes unrelated to this player.

## Owner feedback, 2027-01-02

- With chapters, the scrubber and the two side timers cover the current chapter. The centre timer stays whole-book elapsed/total. Without chapters they cover the whole file.
- The browser strip above the player takes the player's top colour.
