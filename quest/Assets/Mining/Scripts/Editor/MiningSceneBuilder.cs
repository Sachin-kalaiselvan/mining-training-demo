using System.Linq;
using Mining.Drill;
using Mining.Hub;
using Mining.Inspection;
using TMPro;
using Unity.XR.CoreUtils;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;
using UnityEngine.XR.Interaction.Toolkit;
using UnityEngine.XR.Interaction.Toolkit.UI;

namespace Mining.EditorTools
{
    // writes the material library and the four scenes. the world inside each module is
    // built at runtime from code, so these scenes stay tiny and rebuilding is safe
    public static class MiningSceneBuilder
    {
        const string ScenesDir = "Assets/Mining/Scenes";
        const string MatDir = "Assets/Mining/Materials";
        static readonly string[] Modules = { "Hub", "Inspection", "Drill" };

        [MenuItem("Mining/2. Build scenes", priority = 20)]
        public static void BuildAll()
        {
            if (!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo()) return;
            MiningProjectSetup.EnsureFolder(ScenesDir);
            var lib = BuildMatLib();
            BuildBootstrap(lib);
            BuildModule<HubModule>("Hub", FogMode.Linear);
            BuildModule<InspectionModule>("Inspection", FogMode.Linear);
            BuildModule<DrillModule>("Drill", FogMode.ExponentialSquared);
            EditorBuildSettings.scenes = new[] { "Bootstrap" }.Concat(Modules)
                .Select(n => new EditorBuildSettingsScene($"{ScenesDir}/{n}.unity", true)).ToArray();
            EditorSceneManager.OpenScene($"{ScenesDir}/Bootstrap.unity");
            Debug.Log("[mining] scenes built. press play with Bootstrap open");
        }

        static MatLib BuildMatLib()
        {
            MiningProjectSetup.EnsureFolder(MatDir);
            var lit = Shader.Find("Universal Render Pipeline/Lit");
            var unlit = Shader.Find("Universal Render Pipeline/Unlit");
            if (!lit || !unlit) Debug.LogError("[mining] URP shaders not found, run Mining > 1 first");

            Material Mat(string name, Shader sh, System.Action<Material> setup)
            {
                var path = $"{MatDir}/{name}.mat";
                var m = AssetDatabase.LoadAssetAtPath<Material>(path);
                if (!m) { m = new Material(sh) { name = name }; AssetDatabase.CreateAsset(m, path); }
                m.shader = sh;
                setup(m);
                EditorUtility.SetDirty(m);
                return m;
            }

            var libPath = $"{MatDir}/MatLib.asset";
            var lib = AssetDatabase.LoadAssetAtPath<MatLib>(libPath);
            if (!lib) { lib = ScriptableObject.CreateInstance<MatLib>(); AssetDatabase.CreateAsset(lib, libPath); }

            lib.lit = Mat("Base_Lit", lit, m => { m.EnableKeyword("_NORMALMAP"); m.SetFloat("_Smoothness", 0.3f); });
            lib.litEmissive = Mat("Base_LitEmissive", lit, m => { m.EnableKeyword("_EMISSION"); m.SetColor("_EmissionColor", Color.white); m.globalIlluminationFlags = MaterialGlobalIlluminationFlags.RealtimeEmissive; });
            lib.litTransparent = Mat("Base_LitTransparent", lit, m => Transparent(m));
            lib.unlit = Mat("Base_Unlit", unlit, m => { });
            lib.unlitTransparent = Mat("Base_UnlitTransparent", unlit, m => Transparent(m));
            lib.unlitDoubleSided = Mat("Base_UnlitDoubleSided", unlit, m => { m.SetFloat("_Cull", 0); m.doubleSidedGI = true; });
            lib.font = AssetDatabase.FindAssets("LiberationSans SDF t:TMP_FontAsset").Select(AssetDatabase.GUIDToAssetPath)
                .Select(AssetDatabase.LoadAssetAtPath<TMP_FontAsset>).FirstOrDefault(f => f && f.name == "LiberationSans SDF");
            if (!lib.font) Debug.LogWarning("[mining] LiberationSans SDF not found, import TMP Essentials (Mining > 1)");
            EditorUtility.SetDirty(lib);
            AssetDatabase.SaveAssets();
            return lib;
        }

        // urp lit/unlit transparent setup without going through the material inspector
        static void Transparent(Material m)
        {
            m.SetFloat("_Surface", 1);
            m.SetFloat("_Blend", 0);
            m.SetFloat("_SrcBlend", (float)BlendMode.SrcAlpha);
            m.SetFloat("_DstBlend", (float)BlendMode.OneMinusSrcAlpha);
            m.SetFloat("_SrcBlendAlpha", (float)BlendMode.One);
            m.SetFloat("_DstBlendAlpha", (float)BlendMode.OneMinusSrcAlpha);
            m.SetFloat("_ZWrite", 0);
            m.SetOverrideTag("RenderType", "Transparent");
            m.EnableKeyword("_SURFACE_TYPE_TRANSPARENT");
            m.renderQueue = (int)RenderQueue.Transparent;
        }

        static void BuildBootstrap(MatLib lib)
        {
            var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
            new GameObject("XR Interaction Manager").AddComponent<XRInteractionManager>();
            var es = new GameObject("EventSystem");
            es.AddComponent<EventSystem>();
            es.AddComponent<XRUIInputModule>();

            var rigPath = AssetDatabase.FindAssets("\"XR Origin (XR Rig)\" t:Prefab").Select(AssetDatabase.GUIDToAssetPath).FirstOrDefault(p => p.Contains("Starter Assets"));
            GameObject rig = null;
            if (rigPath != null) rig = (GameObject)PrefabUtility.InstantiatePrefab(AssetDatabase.LoadAssetAtPath<GameObject>(rigPath));
            else Debug.LogError("[mining] XR rig prefab not found, run Mining > 1 (imports the XRI Starter Assets)");
            Camera cam = null;
            if (rig)
            {
                cam = rig.GetComponentInChildren<Camera>();
                cam.nearClipPlane = 0.05f; cam.farClipPlane = 600f;
                cam.clearFlags = CameraClearFlags.SolidColor;
                cam.backgroundColor = new Color(0.79f, 0.73f, 0.66f);
                var data = cam.GetComponent<UniversalAdditionalCameraData>();
                if (data) { data.renderPostProcessing = false; data.antialiasing = AntialiasingMode.None; }
            }

            // simulator so it can be driven with mouse + keyboard in the editor without a headset
            var simPath = AssetDatabase.FindAssets("\"XR Interaction Simulator\" t:Prefab").Select(AssetDatabase.GUIDToAssetPath).FirstOrDefault();
            if (simPath != null)
            {
                var sim = (GameObject)PrefabUtility.InstantiatePrefab(AssetDatabase.LoadAssetAtPath<GameObject>(simPath));
                sim.SetActive(false); // switch on by hand when testing without a headset
            }

            var app = new GameObject("App");
            var fader = app.AddComponent<ScreenFader>();
            if (cam) SetRef(fader, "_cam", cam);
            var main = app.AddComponent<MiningApp>();
            SetRef(main, "_lib", lib);
            if (rig) SetRef(main, "_origin", rig.GetComponent<XROrigin>());
            SetRef(main, "_fader", fader);
            EditorSceneManager.SaveScene(scene, $"{ScenesDir}/Bootstrap.unity");
        }

        static void BuildModule<T>(string name, FogMode fog) where T : ModuleBase
        {
            var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
            new GameObject(name).AddComponent<T>();
            // fog is set again at runtime, it's on here so the build keeps the fog shader variants
            RenderSettings.fog = true;
            RenderSettings.fogMode = fog;
            RenderSettings.skybox = null;
            var ls = new LightingSettings { bakedGI = false, realtimeGI = false, name = "Mining_Lighting" };
            var lsPath = MiningProjectSetup.SettingsDir + "/Mining_Lighting.lighting";
            if (!AssetDatabase.LoadAssetAtPath<LightingSettings>(lsPath)) AssetDatabase.CreateAsset(ls, lsPath);
            Lightmapping.lightingSettings = AssetDatabase.LoadAssetAtPath<LightingSettings>(lsPath);
            EditorSceneManager.SaveScene(scene, $"{ScenesDir}/{name}.unity");
        }

        static void SetRef(Object target, string field, Object value)
        {
            var so = new SerializedObject(target);
            var p = so.FindProperty(field);
            if (p == null) { Debug.LogError($"[mining] {target.GetType().Name}.{field} not found"); return; }
            p.objectReferenceValue = value;
            so.ApplyModifiedPropertiesWithoutUndo();
        }
    }
}
