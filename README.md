# Sunglasses on seamless white

One full-screen 3D scene. The screen acts as a window: moving your head moves the viewpoint behind it.

    npm install
    npm run dev        # local
    npm run build      # static site in dist/ (Vercel / Netlify: build command "npm run build", output "dist")

The camera needs https (localhost also works).

- `src/main.js`: window camera, input (head, mouse, phone tilt, drag), lighting. `LENS` sets the viewing distance, `VIEWS` the angle of each button, `GAIN` and `REACH` how strongly the view follows you.
- `model/build.mjs`: the shape of the sunglasses, recovered from the four product photos. `npm run model` rebuilds `public/models/glasses.bin`.
- `src/glasses.js`: loads that shape; materials, lenses and lettering.
- `src/floor.js`, `src/shadow.js`: the white floor and the soft, lens-tinted shadow.
- `src/head.js`: webcam to head position (MediaPipe Face Landmarker), all on the device.
- `?eye=x,y,z` in the address pins the viewpoint, e.g. `?eye=2,1,0`.

MediaPipe normally sends usage statistics to Google. `vite.config.js` removes that, and the Content-Security-Policy in `index.html` blocks any request to another site.
