# Sunglasses in a white room

One full-screen 3D scene. The screen is the open side of a white room; moving your head moves the viewpoint behind it.

    npm install
    npm run dev        # local
    npm run build      # static site in dist/ (Vercel / Netlify: build command "npm run build", output "dist")

The camera needs https (localhost also works).

- `src/main.js`: window camera, input (head, mouse, phone tilt, drag), lighting. `GAIN` and `REACH` set how strongly the view follows you.
- `src/glasses.js`: the sunglasses, in millimetres, traced from the product photos.
- `src/room.js`, `src/shadow.js`: the room and the soft shadow.
- `src/head.js`: webcam to head position (MediaPipe Face Landmarker), all on the device.
- `?eye=x,y,z` in the address pins the viewpoint, e.g. `?eye=0.8,0.6,0`.

MediaPipe normally sends usage statistics to Google. `vite.config.js` removes that, and the Content-Security-Policy in `index.html` blocks any request to another site.
