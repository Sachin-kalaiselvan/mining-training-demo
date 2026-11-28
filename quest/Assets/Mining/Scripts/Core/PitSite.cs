using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.XR.Interaction.Toolkit;
using UnityEngine.XR.Interaction.Toolkit.Locomotion.Teleportation;
using Mining.UI;

namespace Mining
{
    // open pit at first light: ground, benched walls, sky, sun, light tower, cones
    public static class PitSite
    {
        public static void Build(Transform parent, bool cones = true)
        {
            RenderSettings.fog = true;
            RenderSettings.fogMode = FogMode.Linear;
            RenderSettings.fogColor = Pal.Hex("#c9bba9");
            RenderSettings.fogStartDistance = 45;
            RenderSettings.fogEndDistance = 260;
            RenderSettings.ambientMode = AmbientMode.Trilight;
            RenderSettings.ambientSkyColor = Pal.Hex("#b9c3cc");
            RenderSettings.ambientEquatorColor = Pal.Hex("#c9a888");
            RenderSettings.ambientGroundColor = Pal.Hex("#5a4636");
            RenderSettings.skybox = null;
            var cam = MiningApp.I ? MiningApp.I.Head.GetComponent<Camera>() : Camera.main;
            if (cam) { cam.clearFlags = CameraClearFlags.SolidColor; cam.backgroundColor = RenderSettings.fogColor; }

            var sunGo = new GameObject("Sun");
            sunGo.transform.SetParent(parent, false);
            sunGo.transform.rotation = Quaternion.LookRotation(new Vector3(-0.85f, -0.32f, 0.45f));
            var sun = sunGo.AddComponent<Light>();
            sun.type = LightType.Directional; sun.color = Pal.Hex("#ffe0bb"); sun.intensity = 1.5f;
            sun.shadows = LightShadows.Soft; sun.shadowStrength = 0.85f; sun.shadowBias = 0.04f; sun.shadowNormalBias = 0.3f;
            RenderSettings.sun = sun;

            // sky dome
            var sky = new GameObject("Sky");
            sky.transform.SetParent(parent, false);
            sky.transform.localScale = Vector3.one * 400f;
            sky.AddComponent<MeshFilter>().sharedMesh = Shapes.Sphere;
            var smr = sky.AddComponent<MeshRenderer>();
            smr.sharedMaterial = Mats.Sky(); smr.shadowCastingMode = ShadowCastingMode.Off; smr.receiveShadows = false;

            // ground, walkable + teleportable
            var groundMat = Mats.Lit("ground", Color.white, Tex.Ground(), 0, 0.12f, Tex.GroundNormal(), 1.4f, new Vector2(28, 28));
            var ground = new GameObject("Ground");
            ground.transform.SetParent(parent, false);
            ground.AddComponent<MeshFilter>().sharedMesh = Disc(300, 64);
            var gmr = ground.AddComponent<MeshRenderer>(); gmr.sharedMaterial = groundMat;
            ground.AddComponent<MeshCollider>().sharedMesh = ground.GetComponent<MeshFilter>().sharedMesh;
            MakeTeleport(ground);

            var k = new Kit(parent);
            var bench = Mats.Lit("bench", Color.white, Tex.Rock(Pal.Hex("#8a6f55")), 0, 0.08f, Tex.RockNormal(), 1.6f, new Vector2(24, 6));
            var pts = new List<Vector2>();
            float r = 70, y = -2;
            for (int i = 0; i < 9; i++)
            {
                pts.Add(new Vector2(r, y));
                r += 4 + (i % 2) * 2;
                pts.Add(new Vector2(r + 1.5f, y + 0.4f));
                y += 11; r += 8;
                pts.Add(new Vector2(r, y));
            }
            pts.Reverse(); // faces point in toward the pit floor
            k.Mesh(bench, Shapes.Lathe(pts.ToArray(), 96, Mathf.PI * 0.15f, Mathf.PI * 1.45f), new Vector3(10, 0, 0), Quaternion.identity, Vector3.one);

            // berms either side of the haul road
            foreach (var z in new[] { -12f, 14f })
                for (int i = 0; i < 14; i++)
                    k.Rock(bench, new Vector3(-30 + i * 4.3f + Mathf.Sin(i * 3) * 0.8f, 0.1f, z + Mathf.Sin(i * 1.7f) * 0.6f), 1.8f + Mathf.Abs(Mathf.Sin(i * 2.3f)) * 0.6f, i);

            if (cones)
            {
                // ready line
                k.Box(Mats.Lit("paintLine", Pal.Hex("#e8dcc0"), null, 0, 0.1f), new Vector3(7.6f, 0.01f, 0), new Vector3(0.35f, 0.01f, 12));
                foreach (var c in new[] { new Vector3(8.5f, 0, 5), new Vector3(8.5f, 0, -5), new Vector3(-7f, 0, -6.5f) }) Cone(k, c);
            }
            LightTower(k, parent, new Vector3(-10, 0, 9));
            k.Build("Site", true, false);
        }

        public static void MakeTeleport(GameObject go)
        {
            var area = go.AddComponent<TeleportationArea>();
            int m = InteractionLayerMask.GetMask("Teleport");
            area.interactionLayers = m != 0 ? m : 1 << 31;
        }

        static void Cone(Kit k, Vector3 p)
        {
            k.Box(Mats.Lit("coneBase", Pal.Hex("#1b1b1b"), null, 0, 0.1f), p + Vector3.up * 0.03f, new Vector3(0.42f, 0.06f, 0.42f));
            k.Cone(Mats.Lit("cone", Pal.Hex("#e4581c"), null, 0, 0.4f), p + Vector3.up * 0.4f, Vector3.up, 0.16f, 0.01f, 0.72f, 20);
            k.Cyl(Mats.Lit("coneBand", Pal.Hex("#f2f2ee"), null, 0.3f, 0.7f), p + Vector3.up * 0.42f, Vector3.up, 0.115f, 0.1f, 20);
        }

        static void LightTower(Kit k, Transform parent, Vector3 p)
        {
            k.Box(Mats.Lit("genset", Pal.Hex("#d7d2c4"), null, 0, 0.3f), p + Vector3.up * 0.6f, new Vector3(2.6f, 1.2f, 1.3f));
            k.Cyl(Mats.Lit("mast", Pal.Hex("#8d8d87"), null, 0.8f, 0.6f), p + Vector3.up * 5, Vector3.up, 0.1f, 8.5f, 10);
            var lamp = Mats.Glow("towerLamp", Pal.Hex("#fff6dc"), Pal.Hex("#fff0c8"), 3f);
            foreach (var x in new[] { -0.45f, 0.45f })
                foreach (var y in new[] { -0.3f, 0.3f })
                    k.Box(lamp, p + new Vector3(x + 0.1f, 9 + y, 0), new Vector3(0.15f, 0.5f, 0.7f));
            var go = new GameObject("Tower light");
            go.transform.SetParent(parent, false);
            go.transform.localPosition = p + new Vector3(1, 9, 0);
            var l = go.AddComponent<Light>();
            l.type = LightType.Point; l.range = 30; l.intensity = 2.5f; l.color = Pal.Hex("#fff1d0"); l.shadows = LightShadows.None;
        }

        public static Mesh Disc(float radius, int seg)
        {
            var m = Shapes.Lathe(new[] { new Vector2(radius, 0), new Vector2(0.01f, 0) }, seg);
            // lathe uvs run round the ring, ground wants planar ones
            var v = m.vertices; var uv = new Vector2[v.Length];
            for (int i = 0; i < v.Length; i++) uv[i] = new Vector2(v[i].x / (radius * 2) + 0.5f, v[i].z / (radius * 2) + 0.5f);
            m.uv = uv;
            m.RecalculateNormals();
            return m;
        }
    }
}
