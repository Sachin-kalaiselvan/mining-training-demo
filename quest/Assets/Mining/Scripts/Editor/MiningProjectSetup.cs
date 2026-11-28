using System.Linq;
using UnityEditor;
using UnityEditor.Build;
using UnityEditor.PackageManager.UI;
using UnityEditor.XR.Management;
using UnityEditor.XR.Management.Metadata;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;
using UnityEngine.XR.Management;
using UnityEngine.XR.OpenXR;
using UnityEngine.XR.OpenXR.Features.Interactions;
using UnityEngine.XR.OpenXR.Features.MetaQuestSupport;

namespace Mining.EditorTools
{
    // gets a fresh clone into a buildable quest state. safe to run again
    public static class MiningProjectSetup
    {
        public const string SettingsDir = "Assets/Mining/Settings";
        const string Loader = "UnityEngine.XR.OpenXR.OpenXRLoader";
        const string XriPackage = "com.unity.xr.interaction.toolkit";

        [MenuItem("Mining/1. Configure project for Quest", priority = 1)]
        public static void ConfigureAll()
        {
            ConfigurePlayer();
            ConfigureUrp();
            ConfigureXR(BuildTargetGroup.Android, quest: true);
            ConfigureXR(BuildTargetGroup.Standalone, quest: false); // editor play over quest link
            ImportSamples();
            ImportTmpEssentials();
            AssetDatabase.SaveAssets();
            Debug.Log("[mining] project configured. next: Mining > 2. Build scenes");
        }

        public static void ConfigurePlayer()
        {
            PlayerSettings.companyName = "The Ingredient List";
            PlayerSettings.productName = "Shift-ready";
            var android = NamedBuildTarget.Android;
            PlayerSettings.SetApplicationIdentifier(android, "co.theingredientlist.shiftready");
            if (EditorUserBuildSettings.activeBuildTarget != BuildTarget.Android)
                EditorUserBuildSettings.SwitchActiveBuildTarget(BuildTargetGroup.Android, BuildTarget.Android);
            PlayerSettings.SetScriptingBackend(android, ScriptingImplementation.IL2CPP);
            PlayerSettings.Android.targetArchitectures = AndroidArchitecture.ARM64;
            PlayerSettings.Android.minSdkVersion = AndroidSdkVersions.AndroidApiLevel32;
            PlayerSettings.colorSpace = ColorSpace.Linear;
            PlayerSettings.SetUseDefaultGraphicsAPIs(BuildTarget.Android, false);
            PlayerSettings.SetGraphicsAPIs(BuildTarget.Android, new[] { GraphicsDeviceType.Vulkan });
            EditorUserBuildSettings.androidBuildSubtarget = MobileTextureSubtarget.ASTC;
            PlayerSettings.SetManagedStrippingLevel(android, ManagedStrippingLevel.Low);
            PlayerSettings.defaultInterfaceOrientation = UIOrientation.LandscapeLeft;
        }

        public static UniversalRenderPipelineAsset ConfigureUrp()
        {
            EnsureFolder(SettingsDir);
            string assetPath = SettingsDir + "/Mining_URP.asset", rendererPath = SettingsDir + "/Mining_Renderer.asset";
            var asset = AssetDatabase.LoadAssetAtPath<UniversalRenderPipelineAsset>(assetPath);
            if (asset == null)
            {
                var data = ScriptableObject.CreateInstance<UniversalRendererData>();
                AssetDatabase.CreateAsset(data, rendererPath);
                asset = UniversalRenderPipelineAsset.Create(data);
                AssetDatabase.CreateAsset(asset, assetPath);
            }
            // quest profile: msaa 4x, no hdr, sun shadows for the truck, per pixel extra lights
            // for the cap lamp / strobes, and shadows on those so the cap lamp throws them in the tunnel
            var so = new SerializedObject(asset);
            Set(so, "m_MSAA", 4);
            Set(so, "m_SupportsHDR", false);
            Set(so, "m_RequireDepthTexture", false);
            Set(so, "m_RequireOpaqueTexture", false);
            Set(so, "m_MainLightShadowsSupported", true);
            Set(so, "m_MainLightShadowmapResolution", 2048);
            Set(so, "m_ShadowDistance", 35f);
            Set(so, "m_ShadowCascadeCount", 1);
            Set(so, "m_SoftShadowsSupported", true);
            Set(so, "m_AdditionalLightsRenderingMode", 1); // per pixel
            Set(so, "m_AdditionalLightsPerObjectLimit", 4);
            Set(so, "m_AdditionalLightShadowsSupported", true);
            Set(so, "m_AdditionalLightsShadowmapResolution", 1024);
            Set(so, "m_UseSRPBatcher", true);
            Set(so, "m_RenderScale", 1f);
            so.ApplyModifiedPropertiesWithoutUndo();

            GraphicsSettings.defaultRenderPipeline = asset;
            int current = QualitySettings.GetQualityLevel();
            for (int i = 0; i < QualitySettings.names.Length; i++)
            {
                QualitySettings.SetQualityLevel(i, false);
                QualitySettings.renderPipeline = asset;
            }
            QualitySettings.SetQualityLevel(current, false);
            EditorUtility.SetDirty(asset);
            return asset;
        }

        static void Set(SerializedObject so, string field, object v)
        {
            var p = so.FindProperty(field);
            if (p == null) { Debug.LogWarning($"[mining] URP field {field} not found, skipped"); return; }
            switch (v)
            {
                case bool b: p.boolValue = b; break;
                case int i: p.intValue = i; break;
                case float f: p.floatValue = f; break;
            }
        }

        public static void ConfigureXR(BuildTargetGroup group, bool quest)
        {
            if (!EditorBuildSettings.TryGetConfigObject(XRGeneralSettings.k_SettingsKey, out XRGeneralSettingsPerBuildTarget per) || per == null)
            {
                EnsureFolder("Assets/XR");
                per = ScriptableObject.CreateInstance<XRGeneralSettingsPerBuildTarget>();
                AssetDatabase.CreateAsset(per, "Assets/XR/XRGeneralSettingsPerBuildTarget.asset");
                EditorBuildSettings.AddConfigObject(XRGeneralSettings.k_SettingsKey, per, true);
            }
            if (!per.HasSettingsForBuildTarget(group)) per.CreateDefaultSettingsForBuildTarget(group);
            if (!per.HasManagerSettingsForBuildTarget(group)) per.CreateDefaultManagerSettingsForBuildTarget(group);
            per.SettingsForBuildTarget(group).InitManagerOnStart = true;
            XRPackageMetadataStore.AssignLoader(per.ManagerSettingsForBuildTarget(group), Loader, group);
            EditorUtility.SetDirty(per);

            var oxr = OpenXRSettings.GetSettingsForBuildTargetGroup(group);
            if (oxr == null) { Debug.LogWarning($"[mining] no OpenXR settings for {group} yet, run this again once the import is done"); return; }
            oxr.renderMode = OpenXRSettings.RenderMode.SinglePassInstanced;
            Enable<OculusTouchControllerProfile>(oxr);
            if (quest)
            {
                Enable<MetaQuestFeature>(oxr);
                Enable<MetaQuestTouchPlusControllerProfile>(oxr);
                Enable<MetaQuestTouchProControllerProfile>(oxr);
            }
            EditorUtility.SetDirty(oxr);
        }

        static void Enable<T>(OpenXRSettings s) where T : UnityEngine.XR.OpenXR.Features.OpenXRFeature
        {
            var f = s.GetFeature<T>();
            if (f != null) { f.enabled = true; EditorUtility.SetDirty(f); }
            else Debug.LogWarning($"[mining] OpenXR feature {typeof(T).Name} missing");
        }

        public static void ImportSamples()
        {
            foreach (var s in Sample.FindByPackage(XriPackage, null))
                if ((s.displayName == "Starter Assets" || s.displayName == "XR Interaction Simulator") && !s.isImported)
                    s.Import(Sample.ImportOptions.OverridePreviousImports | Sample.ImportOptions.HideImportWindow);
            NameTeleportLayer();
        }

        // starter assets expect interaction layer 31 to be Teleport
        static void NameTeleportLayer()
        {
            var guid = AssetDatabase.FindAssets("t:InteractionLayerSettings").FirstOrDefault();
            if (guid == null) return;
            var so = new SerializedObject(AssetDatabase.LoadMainAssetAtPath(AssetDatabase.GUIDToAssetPath(guid)));
            var names = so.FindProperty("m_LayerNames");
            if (names != null && names.arraySize > 31 && string.IsNullOrEmpty(names.GetArrayElementAtIndex(31).stringValue))
            {
                names.GetArrayElementAtIndex(31).stringValue = "Teleport";
                so.ApplyModifiedPropertiesWithoutUndo();
            }
        }

        public static void ImportTmpEssentials()
        {
            if (AssetDatabase.FindAssets("t:TMP_Settings").Length > 0) return;
            AssetDatabase.ImportPackage("Packages/com.unity.ugui/Package Resources/TMP Essential Resources.unitypackage", false);
        }

        public static void EnsureFolder(string path)
        {
            if (AssetDatabase.IsValidFolder(path)) return;
            var parent = System.IO.Path.GetDirectoryName(path).Replace('\\', '/');
            EnsureFolder(parent);
            AssetDatabase.CreateFolder(parent, System.IO.Path.GetFileName(path));
        }
    }
}
