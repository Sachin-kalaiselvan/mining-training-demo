using System.Linq;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEngine;

namespace Mining.EditorTools
{
    // command line:
    //   Unity -batchmode -quit -projectPath . -buildTarget Android -executeMethod Mining.EditorTools.MiningBuild.BuildQuestApk [-miningDev]
    public static class MiningBuild
    {
        [MenuItem("Mining/3. Build Quest APK", priority = 40)]
        public static void BuildFromMenu() => Build(EditorUserBuildSettings.development);

        // full pipeline for ci: configure, scenes, apk
        public static void SetupAndBuild()
        {
            MiningProjectSetup.ConfigureAll();
            MiningSceneBuilder.BuildAll();
            BuildQuestApk();
        }

        public static void BuildQuestApk()
        {
            bool dev = System.Environment.GetCommandLineArgs().Contains("-miningDev");
            var ok = Build(dev);
            if (Application.isBatchMode) EditorApplication.Exit(ok ? 0 : 1);
        }

        static bool Build(bool dev)
        {
            var scenes = EditorBuildSettings.scenes.Where(s => s.enabled).Select(s => s.path).ToArray();
            if (scenes.Length == 0) { Debug.LogError("[mining] no scenes in build settings, run Mining > 2 first"); return false; }
            var opts = new BuildPlayerOptions
            {
                scenes = scenes,
                locationPathName = $"Builds/ShiftReady{(dev ? "_dev" : "")}.apk",
                target = BuildTarget.Android,
                targetGroup = BuildTargetGroup.Android,
                options = dev ? BuildOptions.Development | BuildOptions.ConnectWithProfiler : BuildOptions.None
            };
            EditorUserBuildSettings.buildAppBundle = false;
            var s = BuildPipeline.BuildPlayer(opts).summary;
            Debug.Log($"[mining] build {s.result}: {s.outputPath} {s.totalSize / (1024f * 1024f):0.0} MB, {s.totalErrors} errors, {s.totalTime}");
            return s.result == BuildResult.Succeeded;
        }
    }
}
