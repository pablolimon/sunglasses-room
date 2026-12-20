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

## Try on

`tryon.html` has one button, **Scan my face**: the visitor looks straight at the camera, turns slowly to the left and to the right, then sees the glasses on their own face in the live camera picture. The same button then reads **Close**. `?embed` is the version for the shop page.

**Privacy.** Everything runs on the visitor's device. No picture or face data leaves the browser, nothing is stored, and the page only loads this site's own files (the Content-Security-Policy in `tryon.html` blocks anything else). Close turns the camera off and discards the scan.

- `src/tryon/face-capture.js`: averages the frames into one face. Real size is estimated from two averages, the width of the iris (11.7 mm) and the distance between the pupils, so expect an error of a few percent. `FOCAL` is the assumed camera lens.
- `src/tryon/head-builder.js`: completes the face into a whole head. It is never shown; the glasses rest on it and it hides their temples.
- `src/tryon/fit.js`: places the glasses at true size. `FIT` holds the settings; `width` is the real front width from the shop page (143 mm).
- `src/tryon/pose.js`: finds the head in each picture. The glasses are drawn on the same picture the face was found in, so they cannot trail behind it.
- `src/tryon/room-light.js`: estimates the light and reflections of the visitor's room from the camera picture.
- `src/tryon/card.js`: the optional **Exact size** step. A bank-size card (85.6 mm) held against the forehead is the ruler; the visitor lines up its two edges on a frozen picture.
- `src/tryon/face-capture.js`: the scan. Pictures from the front and both sides give the real depth of the face. Someone who does not turn still gets a result after 14 seconds, from the front only.
- `src/tryon/hair.js`: finds the hair about 9 times a second with `public/models/hair_segmenter.tflite` (Google MediaPipe, 0.8 MB, served from this site).
- `src/tryon/composite.js`: puts the glasses into the camera picture: hair in front, camera softness, movement blur and grain.
- `src/tryon/mirror-view.js`, `main.js`: the live picture, and the button and scan flow.
- `public/models/canonical_face_model.obj`: MediaPipe's standard face mesh (Apache 2.0), served from this site.

**Changing the frame.** Replace what `createGlasses()` in `src/glasses.js` returns: a group whose first child holds the meshes, in millimetres, front at z = 0, temples towards −z, lowest point at y = 0, the main frame as the first mesh, and `userData.lens` / `userData.decal` set on lenses and lettering. A GLB can be loaded there with Three's `GLTFLoader`. Then adjust `FIT.eyeLevel`.
