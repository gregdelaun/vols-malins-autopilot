import React from "react";
import { Composition, staticFile } from "remotion";
import { Deals } from "./Deals";
import { Thumbnail } from "./Thumbnail";
import fares from "../data/fares.json";
import script from "../data/script.json";
import timing from "../data/timing.json";
import photos from "../data/photos.json";
import captions from "../data/captions.json";

const FPS = 30;

export const RemotionRoot: React.FC = () => {
  const durationInFrames = Math.ceil((timing.total + 0.8) * FPS);
  return (
    <>
    <Composition
      id="Deals"
      component={Deals}
      durationInFrames={durationInFrames}
      fps={FPS}
      width={1080}
      height={1920}
      defaultProps={{ fares, script, timing, photos, captions, audio: staticFile("audio/narration.wav") }}
    />
    <Composition
      id="Thumbnail"
      component={Thumbnail}
      durationInFrames={1}
      fps={FPS}
      width={1280}
      height={720}
      defaultProps={{ fares, photos }}
    />
    </>
  );
};
