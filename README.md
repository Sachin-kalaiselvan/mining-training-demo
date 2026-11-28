# mining training demo

browser + Quest training demo built for the NEXA brief. four modules, laid out like a shift:

- **pre-shift inspection** - walk round a 90t haul truck, 10 check points, faults are random every run, critical misses fail you
- **gas alarm and escape** - underground, gas monitor alarms, fit the self-rescuer, follow the reflectors to the refuge chamber
- **conveyor digital twin** - live conveyor model fed by simulated sensors, one fault develops, catch it early and pick the right action
- **slurry pump strip-down** - explode view, cutaway with the slurry path running, then strip and rebuild in order

scores and attempts are saved in the browser and show on the records page.

inspection and the gas drill run in a Meta Quest too - open the site in the Quest browser and hit Enter VR. teleport / thumbstick to move, trigger to click.

there's also a native Unity build of those two in `quest/`, see `quest/README.md`.

all the 3d is built in code (no downloaded models or textures). swapping in real CAD / glTF from the client is the next step, the module logic doesn't care where the meshes come from.

## run it

```
npm install
npm run dev
```

## deploy

vercel, framework preset Vite. `vercel.json` already rewrites routes to index.html.

## stack

vite, react, typescript, three + react-three-fiber, drei, @react-three/xr (webxr), postprocessing, framer-motion, zustand
