using System.Collections.Generic;
using Mining.UI;
using TMPro;
using UnityEngine;
using UnityEngine.Rendering;

namespace Mining.Drill
{
    // level 4 layout. main drive runs from the face (z=-6) to a junction at z=36.
    // left (-x) goes to the refuge chamber, right (+x) is a barricaded fall of ground
    public static class TunnelBuilder
    {
        public const float W = 5f, WallH = 2.6f, RoofH = 4.0f;
        public const float JunctionZ = 36f, FaceZ = -6f, WrongLineX = 6f;
        public static readonly Vector3 ChamberDoor = new Vector3(-27.6f, 0, 36f);

        public class Built
        {
            public List<Light> DriveLights = new List<Light>();
            public List<Renderer> DriveLamps = new List<Renderer>();
            public List<Strobe> Strobes = new List<Strobe>();
            public Transform DoorButton, PhoneButton;
        }

        public static Built Build(Transform parent)
        {
            var b = new Built();
            var rock = Mats.Lit("tunnelRock", Color.white, Tex.Rock(Pal.Hex("#7a7268")), 0, 0.15f, Tex.RockNormal(), 1.6f, new Vector2(1, 1));
            var floorMat = Mats.Lit("tunnelFloor", Pal.Hex("#8d847a"), Tex.Ground(), 0, 0.35f, Tex.GroundNormal(), 1.2f, new Vector2(20, 16));

            // rock shells, one collider each so you can't walk through walls
            Shell(parent, "Main drive", new Vector3(0, 0, FaceZ), Vector3.forward, JunctionZ - 2.4f - FaceZ, 1, rock);
            Shell(parent, "To refuge", new Vector3(-2.4f, 0, JunctionZ), Vector3.left, 32f, 7, rock);
            Shell(parent, "Barricaded", new Vector3(2.4f, 0, JunctionZ), Vector3.right, 22.5f, 13, rock);

            var k = new Kit(parent);
            // junction roof, back wall, end walls
            k.Box(rock, new Vector3(0, RoofH - 0.1f, JunctionZ), new Vector3(5.4f, 0.3f, 5.4f));
            k.Box(rock, new Vector3(0, 2, JunctionZ + 2.7f), new Vector3(5.6f, 4.6f, 0.6f));
            k.Box(rock, new Vector3(0, 2, FaceZ - 0.3f), new Vector3(5.6f, 4.6f, 0.6f));
            k.Box(rock, new Vector3(-34.6f, 2, JunctionZ), new Vector3(0.6f, 4.6f, 5.6f));
            k.Box(rock, new Vector3(25.4f, 2, JunctionZ), new Vector3(0.6f, 4.6f, 5.6f));
            k.Build("Ends", true, true);

            // floor, walkable + teleport
            var floor = new GameObject("Floor");
            floor.transform.SetParent(parent, false);
            floor.transform.localPosition = new Vector3(-4, 0, 16);
            var fm = Shapes.Cube;
            floor.transform.localScale = new Vector3(64, 0.1f, 50);
            floor.transform.localPosition += Vector3.down * 0.05f;
            floor.AddComponent<MeshFilter>().sharedMesh = fm;
            floor.AddComponent<MeshRenderer>().sharedMaterial = floorMat;
            floor.AddComponent<BoxCollider>();
            PitSite.MakeTeleport(floor);

            var water = Mats.Clear("water", new Color(0.29f, 0.27f, 0.23f, 0.5f), 0.97f);
            k.Cyl(water, new Vector3(0.6f, 0.02f, 8), Vector3.up, 1.1f, 0.01f, 24);
            k.Cyl(water, new Vector3(-0.8f, 0.02f, 22), Vector3.up, 0.8f, 0.01f, 24);
            k.Cyl(water, new Vector3(-14, 0.02f, JunctionZ - 0.5f), Vector3.up, 1.4f, 0.01f, 24);

            // roof bolts + mesh plates
            var plate = Mats.Lit("boltPlate", Pal.Hex("#7d7a72"), null, 0.8f, 0.5f);
            void Bolts(Vector3 c, Vector3 across)
            {
                foreach (var off in new[] { -1.4f, 0f, 1.4f })
                    k.Box(plate, c + across * off + Vector3.up * (RoofH - 0.12f - Mathf.Abs(off) * 0.35f), new Vector3(0.22f, 0.03f, 0.22f), Quaternion.Euler(0, (c.x * 13 + c.z) % 90, 0));
            }
            for (float z = -4; z < 33; z += 1.6f) Bolts(new Vector3(0, 0, z), Vector3.right);
            for (float x = -4; x > -33; x -= 1.6f) Bolts(new Vector3(x, 0, JunctionZ), Vector3.forward);
            for (float x = 4; x < 22; x += 1.6f) Bolts(new Vector3(x, 0, JunctionZ), Vector3.forward);

            // vent duct + cables
            var duct = Mats.Lit("duct", Pal.Hex("#d4a417"), null, 0, 0.35f);
            var cable = Mats.Lit("cable", Pal.Hex("#141414"), null, 0, 0.45f);
            k.Cyl(duct, new Vector3(1.3f, 3.3f, 15), Vector3.forward, 0.32f, 42, 16, true);
            for (int i = 0; i < 14; i++) k.Cyl(cable, new Vector3(1.3f, 3.3f, -5 + i * 3), Vector3.forward, 0.34f, 0.05f, 16);
            foreach (var dy in new[] { 0f, 0.12f, 0.24f }) k.Cyl(cable, new Vector3(-2.25f, 2.2f + dy, 15), Vector3.forward, 0.035f, 42, 8);

            // green reflectors along the escape route
            var refl = Mats.Glow("reflector", Color.white, Pal.Hex("#3a8f5a"), 0.35f);
            refl.SetTexture("_BaseMap", Tex.Reflective());
            for (int i = 0; i < 5; i++) k.Box(refl, new Vector3(-2.15f, 1.2f, 4 + i * 7), new Vector3(0.02f, 0.25f, 0.5f));
            for (int i = 0; i < 4; i++) k.Box(refl, new Vector3(-6 - i * 6, 1.2f, JunctionZ - 2.25f), new Vector3(0.5f, 0.25f, 0.02f));

            // fall of ground past the barricade
            var loose = Mats.Lit("looseRock", Color.white, Tex.Rock(Pal.Hex("#6e665c")), 0, 0.1f, Tex.RockNormal(), 1.4f);
            for (int i = 0; i < 46; i++)
            {
                float t = i / 46f;
                k.Rock(loose, new Vector3(19 + t * 5 + Mathf.Sin(i * 3.1f) * 1.2f, 0.2f + (1 - Mathf.Abs(Mathf.Sin(i * 1.7f))) * t * 2.2f, JunctionZ - Mathf.Sin(i * 7.3f) * 2), 0.3f + Mathf.Abs(Mathf.Sin(i * 5.7f)) * 0.6f, i);
            }
            // barricade: posts + hazard tape
            var tape = Mats.Lit("tape", Color.white, Tex.Hazard(), 0, 0.3f, null, 1, new Vector2(6, 1));
            foreach (var z in new[] { -2.1f, 2.1f }) k.Cyl(Mats.Lit("post", Pal.Hex("#c9c4b8"), null, 0, 0.3f), new Vector3(WrongLineX + 1, 0.6f, JunctionZ + z), Vector3.up, 0.05f, 1.2f, 8);
            k.Box(tape, new Vector3(WrongLineX + 1, 1.0f, JunctionZ), new Vector3(0.02f, 0.12f, 4.2f));
            k.Box(tape, new Vector3(WrongLineX + 1, 0.6f, JunctionZ), new Vector3(0.02f, 0.12f, 4.2f));

            // drive lights (go out when the power trips)
            var lampMat = Mats.GlowInstance("driveLamp", Pal.Hex("#dddddd"), Pal.Hex("#f4f8ff") * 3f);
            foreach (var z in new[] { -2f, 10f, 22f, 33f })
            {
                var go = new GameObject("Drive light");
                go.transform.SetParent(parent, false);
                go.transform.localPosition = new Vector3(0, RoofH - 0.35f, z);
                go.AddComponent<MeshFilter>().sharedMesh = Shapes.Cube;
                go.transform.localScale = new Vector3(0.18f, 0.08f, 1.2f);
                var r = go.AddComponent<MeshRenderer>(); r.sharedMaterial = lampMat; r.shadowCastingMode = ShadowCastingMode.Off;
                b.DriveLamps.Add(r);
                var lg = new GameObject("Light"); lg.transform.SetParent(parent, false); lg.transform.localPosition = new Vector3(0, RoofH - 0.6f, z);
                var l = lg.AddComponent<Light>(); l.type = LightType.Point; l.range = 11; l.intensity = 1.6f; l.color = Pal.Hex("#e6eeff"); l.shadows = LightShadows.None;
                b.DriveLights.Add(l);
            }
            b.Strobes.Add(Strobe.Create(parent, new Vector3(-1.9f, 3.0f, 2), Pal.Hex("#ff8a1a")));
            b.Strobes.Add(Strobe.Create(parent, new Vector3(1.9f, 3.0f, JunctionZ - 2), Pal.Hex("#ff8a1a")));

            Sign(parent, new Vector3(1.9f, 1.7f, JunctionZ + 2.3f), Quaternion.identity, Pal.Hex("#1f7a44"), "Refuge chamber 28 m", "Escape route  <<", 1.6f);
            Sign(parent, new Vector3(6.5f, 1.8f, JunctionZ - 2.2f), Quaternion.Euler(0, 180, 0), Pal.Hex("#b3261e"), "No entry", "Barricaded, bad ground", 1.4f);

            // refuge chamber
            var steel = Mats.Paint("chamberSteel", Pal.Hex("#c8ccc6"), 0.6f, 40);
            var c0 = new Vector3(-31, 0, JunctionZ);
            k.Box(steel, c0 + Vector3.up * 1.25f, new Vector3(6, 2.5f, 3));
            foreach (var x in new[] { -2.4f, -1.2f, 0f, 1.2f, 2.4f }) k.Box(steel, c0 + new Vector3(x, 1.25f, 0), new Vector3(0.08f, 2.56f, 3.06f));
            k.Box(Mats.Lit("chamberDoor", Pal.Hex("#2a6e45"), null, 0.3f, 0.4f), c0 + new Vector3(3.02f, 1.05f, 0), new Vector3(0.06f, 1.9f, 0.95f));
            k.Box(Mats.Lit("handle", Pal.Hex("#d8d8d0"), null, 0.8f, 0.7f), c0 + new Vector3(3.07f, 1.0f, -0.33f), new Vector3(0.06f, 0.35f, 0.05f));
            k.Box(Mats.Lit("phoneBox", Pal.Hex("#f2b705"), null, 0, 0.4f), c0 + new Vector3(3.06f, 1.3f, 1.1f), new Vector3(0.12f, 0.34f, 0.26f));
            k.Build("Tunnel kit", true, true);
            var green = Mats.Glow("chamberLamp", Pal.Hex("#22c55e"), Pal.Hex("#22c55e"), 3f);
            var lamp = new GameObject("Chamber lamp"); lamp.transform.SetParent(parent, false); lamp.transform.localPosition = c0 + new Vector3(3.04f, 2.58f, -0.9f);
            lamp.AddComponent<MeshFilter>().sharedMesh = Shapes.Sphere; lamp.transform.localScale = Vector3.one * 0.09f;
            lamp.AddComponent<MeshRenderer>().sharedMaterial = green;
            b.Strobes.Add(Strobe.Create(parent, c0 + new Vector3(3.6f, 2.4f, -0.9f), Pal.Hex("#3ddc84"), slow: true));
            var work = new GameObject("Chamber light"); work.transform.SetParent(parent, false); work.transform.localPosition = c0 + new Vector3(4.5f, 2.2f, 0);
            var wl = work.AddComponent<Light>(); wl.type = LightType.Point; wl.range = 7; wl.intensity = 1.2f; wl.color = Pal.Hex("#e8f0ff");
            Sign(parent, c0 + new Vector3(3.05f, 2.2f, 0), Quaternion.Euler(0, -90, 0), new Color(0, 0, 0, 0), "Refuge chamber", "", 1.6f);

            var db = new GameObject("Door button"); db.transform.SetParent(parent, false); db.transform.localPosition = c0 + new Vector3(3.3f, 1.2f, -0.1f); b.DoorButton = db.transform;
            var pb = new GameObject("Phone button"); pb.transform.SetParent(parent, false); pb.transform.localPosition = c0 + new Vector3(3.3f, 1.35f, 1.1f); b.PhoneButton = pb.transform;
            return b;
        }

        static void Shell(Transform parent, string name, Vector3 start, Vector3 dir, float length, int seed, Material mat)
        {
            var right = Vector3.Cross(Vector3.up, dir).normalized;
            var prof = new List<Vector2>();
            const int wallSteps = 6, archSteps = 14;
            for (int i = 0; i <= wallSteps; i++) prof.Add(new Vector2(W / 2, i / (float)wallSteps * WallH));
            for (int i = 1; i < archSteps; i++)
            {
                float a = i / (float)archSteps * Mathf.PI;
                prof.Add(new Vector2(Mathf.Cos(a) * W / 2, WallH + Mathf.Sin(a) * (RoofH - WallH)));
            }
            for (int i = wallSteps; i >= 0; i--) prof.Add(new Vector2(-W / 2, i / (float)wallSteps * WallH));

            int steps = Mathf.Max(2, Mathf.RoundToInt(length / 0.35f));
            int m = prof.Count;
            var verts = new Vector3[(steps + 1) * m];
            var uvs = new Vector2[verts.Length];
            int k = 0;
            for (int s = 0; s <= steps; s++)
            {
                float t = s / (float)steps * length;
                float per = 0;
                for (int j = 0; j < m; j++)
                {
                    var pr = prof[j];
                    if (j > 0) per += Vector2.Distance(pr, prof[j - 1]);
                    var p = start + dir * t + right * pr.x + Vector3.up * pr.y;
                    float n = Noise.Fbm(p.x * 0.09f + seed, p.z * 0.09f + p.y * 0.13f, 1, 4, 3) - 0.5f;
                    float fine = Noise.Fbm(p.x * 0.6f, p.z * 0.6f + p.y * 0.5f, 1, 2, 9) - 0.5f;
                    float amt = (n * 0.9f + fine * 0.18f) * (pr.y < 0.1f ? 0.2f : 1f);
                    // push along the profile normal (out of the tunnel is positive)
                    Vector2 pn = pr.y <= WallH ? new Vector2(Mathf.Sign(pr.x), 0) : new Vector2(pr.x / (W / 2), (pr.y - WallH) / (RoofH - WallH)).normalized;
                    p += right * pn.x * amt + Vector3.up * pn.y * amt;
                    verts[k] = p;
                    uvs[k] = new Vector2(per / 3f, t / 3f);
                    k++;
                }
            }
            var tris = new List<int>(steps * m * 6);
            for (int s = 0; s < steps; s++)
                for (int j = 0; j < m - 1; j++)
                {
                    int a = s * m + j, b = (s + 1) * m + j;
                    tris.Add(a); tris.Add(b); tris.Add(a + 1);
                    tris.Add(b); tris.Add(b + 1); tris.Add(a + 1);
                }
            var mesh = new Mesh { name = name, indexFormat = IndexFormat.UInt32 };
            mesh.vertices = verts; mesh.uv = uvs; mesh.SetTriangles(tris, 0);
            mesh.RecalculateNormals(); mesh.RecalculateTangents(); mesh.RecalculateBounds();
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            go.AddComponent<MeshFilter>().sharedMesh = mesh;
            go.AddComponent<MeshRenderer>().sharedMaterial = mat;
            go.AddComponent<MeshCollider>().sharedMesh = mesh;
        }

        static void Sign(Transform parent, Vector3 pos, Quaternion rot, Color bg, string line1, string line2, float width)
        {
            var go = new GameObject("Sign " + line1);
            go.transform.SetParent(parent, false);
            go.transform.localPosition = pos; go.transform.localRotation = rot;
            if (bg.a > 0)
            {
                var board = new GameObject("Board"); board.transform.SetParent(go.transform, false);
                board.transform.localScale = new Vector3(width, 0.62f, 0.03f);
                board.transform.localPosition = new Vector3(0, 0, 0.02f);
                board.AddComponent<MeshFilter>().sharedMesh = Shapes.Cube;
                board.AddComponent<MeshRenderer>().sharedMaterial = Mats.Glow("sign" + bg, bg, bg, 0.25f);
            }
            void Line(string s, float size, float y)
            {
                if (string.IsNullOrEmpty(s)) return;
                var t = new GameObject("Text").AddComponent<TextMeshPro>();
                t.transform.SetParent(go.transform, false);
                t.transform.localPosition = new Vector3(0, y, -0.005f);
                if (Mats.Lib && Mats.Lib.font) t.font = Mats.Lib.font;
                t.text = s; t.fontSize = size; t.alignment = TextAlignmentOptions.Center; t.color = Color.white; t.fontStyle = FontStyles.Bold;
                t.rectTransform.sizeDelta = new Vector2(width, 0.3f);
            }
            Line(line1, 1.5f, 0.08f);
            Line(line2, 1.1f, -0.15f);
        }
    }

    public class Strobe : MonoBehaviour
    {
        Light _l; Material _m; Color _c; bool _slow;
        public bool On = true;

        public static Strobe Create(Transform parent, Vector3 pos, Color c, bool slow = false)
        {
            var go = new GameObject("Strobe");
            go.transform.SetParent(parent, false);
            go.transform.localPosition = pos;
            var body = new GameObject("Lens"); body.transform.SetParent(go.transform, false);
            body.transform.localScale = new Vector3(0.18f, 0.16f, 0.18f);
            body.AddComponent<MeshFilter>().sharedMesh = Shapes.Cylinder(14);
            var s = go.AddComponent<Strobe>();
            s._c = c; s._slow = slow;
            s._m = Mats.GlowInstance("strobe", c, c);
            body.AddComponent<MeshRenderer>().sharedMaterial = s._m;
            s._l = go.AddComponent<Light>(); s._l.type = LightType.Point; s._l.color = c; s._l.range = slow ? 14 : 12; s._l.shadows = LightShadows.None;
            return s;
        }

        void Update()
        {
            float on = _slow ? (Mathf.Sin(Time.time * 3) > 0 ? 1 : 0.25f) : (Mathf.Sin(Time.time * 9) > 0.55f ? 1 : 0);
            if (!On) on = 0;
            _l.intensity = on * 3f;
            Mats.SetEmission(_m, _c * (0.3f + on * 4f));
        }
    }
}
