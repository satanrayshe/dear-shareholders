// Loaded only where WebGPU exists and motion is welcome. The photograph on the
// cover is redrawn through one shader canvas so that it ripples under the cursor,
// like ink that has not quite dried. The real image stays underneath.

import { CursorRipples, ImageTexture, Shader } from "shaders/react";

export default function RippleShader({ imageUrl, ready, onReady }: { imageUrl: string; ready: boolean; onReady: () => void }) {
  return (
    <Shader className={`ripple-layer${ready ? " is-ready" : ""}`} toneMapping="aces" disableTelemetry onReady={onReady} data-cursor-ripple-shader aria-hidden="true">
      <ImageTexture url={imageUrl} objectFit="cover" />
      <CursorRipples decay={7.3} radius={0.6} />
    </Shader>
  );
}
