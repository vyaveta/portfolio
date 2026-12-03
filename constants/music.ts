// Songs in the Music app. To add one, put the audio file (and a square cover image) in public/music/
// and add an entry here. Durations are read from the files themselves.

export type Track = {
  id: string;
  title: string;
  artist: string;
  album: string;
  /** Audio file under public/. */
  src: string;
  /** Square cover image under public/. */
  cover: string;
};

export const TRACKS: Track[] = [
  {
    id: "faded",
    title: "Faded",
    artist: "Alan Walker",
    album: "Different World",
    src: "/music/faded.mp3",
    cover: "/music/thumbnail.png",
  },
];
