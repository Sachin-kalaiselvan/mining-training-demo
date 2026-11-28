# shift-ready, quest build

native Meta Quest version of the two VR modules from the web demo. Unity 6000.3.29f1 (6.3 LTS), URP, OpenXR, XR Interaction Toolkit 3.3.2.

- **hub** - stand on the ready line in the pit, pick a module, see your records
- **pre-shift inspection** - walk round haul truck 214, 10 markers, faults random each run, sign it off or tag it out
- **gas alarm and escape** - level 4 drive. gas monitor on your left wrist, it alarms, power trips, smoke rolls in. grab the self-rescuer off your belt (grip) and bring it to your mouth, follow the green reflectors, seal the refuge chamber and call control

scoring is the same rules as the web version (`Assets/Mining/Scripts/Logic`), so a trainee gets the same score either way. attempts save on the headset.

all the geometry and textures are built from code when a module loads (truck, pit, tunnel), no imported models yet. dropping in client CAD later means swapping the builder for a prefab, the module logic stays.

## first time setup

1. open the `quest` folder in Unity Hub with 6000.3.29f1 + Android build support
2. **Mining > 1. Configure project for Quest** (android, IL2CPP arm64, vulkan, URP asset, OpenXR + Quest features, imports XRI starter assets + TMP essentials). run it a second time if it warns about OpenXR settings not existing yet
3. **Mining > 2. Build scenes** (material library + Bootstrap, Hub, Inspection, Drill)
4. **Mining > 3. Build Quest APK** -> `Builds/ShiftReady.apk`

or in one go from the command line:

```
Unity -batchmode -quit -projectPath . -buildTarget Android -executeMethod Mining.EditorTools.MiningBuild.SetupAndBuild -logFile build.log
```

## run it

- headset over Quest Link: open `Assets/Mining/Scenes/Bootstrap.unity`, press play
- no headset: in Bootstrap, switch on the `XR Interaction Simulator` object, press play
- on device: `adb install -r Builds/ShiftReady.apk`, then App Library > Unknown sources > Shift-ready

## controls

- left stick walk, right stick turn, push right stick forward to teleport
- trigger on markers and panel buttons
- grip to grab the self-rescuer

## where it's at

code compiles against the real Unity 6.3 + package sources (see `Tools/compile-check`) and the scoring logic has unit tests. it has **not** been opened in the editor or run on a headset yet, so expect a round of fixes the first time: shader looks, panel sizes, marker spots, performance.
