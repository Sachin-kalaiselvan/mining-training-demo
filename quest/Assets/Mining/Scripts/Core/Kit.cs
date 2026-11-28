using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace Mining
{
    // collects geometry per material and bakes it into one mesh per material.
    // keeps draw calls low on quest, a whole haul truck ends up as ~15 renderers
    public class Kit
    {
        readonly Transform _parent;
        readonly Dictionary<Material, List<CombineInstance>> _parts = new Dictionary<Material, List<CombineInstance>>();
        public Matrix4x4 Frame = Matrix4x4.identity; // everything added goes through this

        public Kit(Transform parent) { _parent = parent; }

        public void Add(Material m, Mesh mesh, Matrix4x4 local)
        {
            if (!_parts.TryGetValue(m, out var list)) _parts[m] = list = new List<CombineInstance>();
            list.Add(new CombineInstance { mesh = mesh, transform = Frame * local });
        }

        public void Box(Material m, Vector3 center, Vector3 size, Quaternion? rot = null) =>
            Add(m, Shapes.Cube, Matrix4x4.TRS(center, rot ?? Quaternion.identity, size));

        // cylinder between two points
        public void Tube(Material m, Vector3 a, Vector3 b, float r, int seg = 12, bool open = false)
        {
            var d = b - a;
            if (d.sqrMagnitude < 1e-6f) return;
            var q = Quaternion.FromToRotation(Vector3.up, d.normalized);
            Add(m, open ? Shapes.CylinderOpen(seg) : Shapes.Cylinder(seg), Matrix4x4.TRS((a + b) * 0.5f, q, new Vector3(r, d.magnitude, r)));
        }

        // cylinder centred on c with its axis along dir
        public void Cyl(Material m, Vector3 c, Vector3 dir, float r, float len, int seg = 24, bool open = false) =>
            Tube(m, c - dir.normalized * len * 0.5f, c + dir.normalized * len * 0.5f, r, seg, open);

        public void Cone(Material m, Vector3 c, Vector3 dir, float rBottom, float rTop, float len, int seg = 16) =>
            Add(m, Shapes.Frustum(seg, rBottom, rTop), Matrix4x4.TRS(c, Quaternion.FromToRotation(Vector3.up, dir.normalized), new Vector3(1, len, 1)));

        public void Sphere(Material m, Vector3 c, Vector3 scale, Quaternion? rot = null) =>
            Add(m, Shapes.Sphere, Matrix4x4.TRS(c, rot ?? Quaternion.identity, scale));

        public void Rock(Material m, Vector3 c, float size, int seed) =>
            Add(m, Shapes.Rock(seed), Matrix4x4.TRS(c, Quaternion.Euler(seed * 37 % 360, seed * 71 % 360, 0), Vector3.one * size));

        public void Mesh(Material m, Mesh mesh, Vector3 pos, Quaternion rot, Vector3 scale) => Add(m, mesh, Matrix4x4.TRS(pos, rot, scale));

        public GameObject Build(string name, bool shadows = true, bool collider = false)
        {
            var root = new GameObject(name);
            root.transform.SetParent(_parent, false);
            foreach (var kv in _parts)
            {
                var mesh = new Mesh { indexFormat = IndexFormat.UInt32, name = name + "_" + kv.Key.name };
                mesh.CombineMeshes(kv.Value.ToArray(), true, true);
                mesh.RecalculateBounds();
                var go = new GameObject(kv.Key.name);
                go.transform.SetParent(root.transform, false);
                go.AddComponent<MeshFilter>().sharedMesh = mesh;
                var mr = go.AddComponent<MeshRenderer>();
                mr.sharedMaterial = kv.Key;
                mr.shadowCastingMode = shadows ? ShadowCastingMode.On : ShadowCastingMode.Off;
                if (collider) go.AddComponent<MeshCollider>().sharedMesh = mesh;
            }
            _parts.Clear();
            return root;
        }
    }

    // unit meshes. cube is 1x1x1, cylinder is radius 1 height 1 along y, sphere radius 1
    public static class Shapes
    {
        static Mesh _cube, _sphere;
        static readonly Dictionary<int, Mesh> _cyl = new Dictionary<int, Mesh>(), _cylOpen = new Dictionary<int, Mesh>(), _rocks = new Dictionary<int, Mesh>();

        public static Mesh Cube => _cube ? _cube : _cube = MakeCube();
        public static Mesh Sphere => _sphere ? _sphere : _sphere = MakeSphere(16, 10);
        public static Mesh Cylinder(int seg) => _cyl.TryGetValue(seg, out var m) && m ? m : _cyl[seg] = MakeFrustum(seg, 1, 1, true);
        public static Mesh CylinderOpen(int seg) => _cylOpen.TryGetValue(seg, out var m) && m ? m : _cylOpen[seg] = MakeFrustum(seg, 1, 1, false);
        public static Mesh Frustum(int seg, float rb, float rt) => MakeFrustum(seg, rb, rt, true);

        static Mesh MakeCube()
        {
            var v = new List<Vector3>(); var n = new List<Vector3>(); var uv = new List<Vector2>(); var t = new List<int>();
            void Face(Vector3 normal, Vector3 u, Vector3 w)
            {
                int i = v.Count;
                var c = normal * 0.5f;
                v.Add(c - u * 0.5f - w * 0.5f); v.Add(c + u * 0.5f - w * 0.5f); v.Add(c + u * 0.5f + w * 0.5f); v.Add(c - u * 0.5f + w * 0.5f);
                for (int k = 0; k < 4; k++) n.Add(normal);
                uv.Add(new Vector2(0, 0)); uv.Add(new Vector2(1, 0)); uv.Add(new Vector2(1, 1)); uv.Add(new Vector2(0, 1));
                t.AddRange(new[] { i, i + 2, i + 1, i, i + 3, i + 2 });
            }
            Face(Vector3.up, Vector3.right, Vector3.forward);
            Face(Vector3.down, Vector3.right, Vector3.back);
            Face(Vector3.right, Vector3.forward, Vector3.up);
            Face(Vector3.left, Vector3.back, Vector3.up);
            Face(Vector3.forward, Vector3.left, Vector3.up);
            Face(Vector3.back, Vector3.right, Vector3.up);
            return Finish("cube", v, n, uv, t);
        }

        // frustum along y from -0.5 to 0.5
        static Mesh MakeFrustum(int seg, float rb, float rt, bool caps)
        {
            var v = new List<Vector3>(); var n = new List<Vector3>(); var uv = new List<Vector2>(); var t = new List<int>();
            float slope = rb - rt;
            for (int i = 0; i <= seg; i++)
            {
                float a = i / (float)seg * Mathf.PI * 2f;
                var d = new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a));
                var nn = (d + Vector3.up * slope).normalized;
                v.Add(d * rb + Vector3.down * 0.5f); n.Add(nn); uv.Add(new Vector2(i / (float)seg, 0));
                v.Add(d * rt + Vector3.up * 0.5f); n.Add(nn); uv.Add(new Vector2(i / (float)seg, 1));
            }
            for (int i = 0; i < seg; i++)
            {
                int a = i * 2;
                t.AddRange(new[] { a, a + 1, a + 3, a, a + 3, a + 2 });
            }
            if (caps)
            {
                foreach (var top in new[] { false, true })
                {
                    float y = top ? 0.5f : -0.5f; float r = top ? rt : rb;
                    if (r <= 0) continue;
                    int c = v.Count;
                    v.Add(new Vector3(0, y, 0)); n.Add(top ? Vector3.up : Vector3.down); uv.Add(new Vector2(0.5f, 0.5f));
                    for (int i = 0; i <= seg; i++)
                    {
                        float a = i / (float)seg * Mathf.PI * 2f;
                        v.Add(new Vector3(Mathf.Cos(a) * r, y, Mathf.Sin(a) * r)); n.Add(top ? Vector3.up : Vector3.down);
                        uv.Add(new Vector2(0.5f + Mathf.Cos(a) * 0.5f, 0.5f + Mathf.Sin(a) * 0.5f));
                    }
                    for (int i = 0; i < seg; i++)
                    {
                        if (top) t.AddRange(new[] { c, c + i + 2, c + i + 1 });
                        else t.AddRange(new[] { c, c + i + 1, c + i + 2 });
                    }
                }
            }
            return Finish("frustum", v, n, uv, t);
        }

        static Mesh MakeSphere(int lon, int lat)
        {
            var v = new List<Vector3>(); var n = new List<Vector3>(); var uv = new List<Vector2>(); var t = new List<int>();
            for (int y = 0; y <= lat; y++)
            {
                float th = y / (float)lat * Mathf.PI;
                for (int x = 0; x <= lon; x++)
                {
                    float ph = x / (float)lon * Mathf.PI * 2f;
                    var p = new Vector3(Mathf.Sin(th) * Mathf.Cos(ph), Mathf.Cos(th), Mathf.Sin(th) * Mathf.Sin(ph));
                    v.Add(p); n.Add(p); uv.Add(new Vector2(x / (float)lon, 1 - y / (float)lat));
                }
            }
            for (int y = 0; y < lat; y++)
                for (int x = 0; x < lon; x++)
                {
                    int a = y * (lon + 1) + x, b = a + lon + 1;
                    t.AddRange(new[] { a, a + 1, b, b, a + 1, b + 1 });
                }
            return Finish("sphere", v, n, uv, t);
        }

        // lumpy low poly rock, radius ~1
        public static Mesh Rock(int seed)
        {
            seed %= 8;
            if (_rocks.TryGetValue(seed, out var m) && m) return m;
            var s = MakeSphere(9, 6);
            var verts = s.vertices;
            for (int i = 0; i < verts.Length; i++)
            {
                var p = verts[i];
                float k = 0.72f + Noise.Fbm(p.x * 0.9f + seed * 3.1f, p.y * 0.9f + p.z * 0.7f, 1, 3, seed) * 0.55f;
                verts[i] = new Vector3(p.x * k, p.y * k * 0.8f, p.z * k);
            }
            // weld seam so normals stay smooth enough
            s.vertices = verts;
            s.RecalculateNormals();
            s.RecalculateBounds();
            return _rocks[seed] = s;
        }

        // surface of revolution around y. points are (radius, height)
        public static Mesh Lathe(Vector2[] pts, int seg, float phiStart = 0, float phiLen = Mathf.PI * 2f)
        {
            var v = new List<Vector3>(); var n = new List<Vector3>(); var uv = new List<Vector2>(); var t = new List<int>();
            int m = pts.Length;
            for (int i = 0; i <= seg; i++)
            {
                float a = phiStart + i / (float)seg * phiLen;
                float c = Mathf.Cos(a), s = Mathf.Sin(a);
                for (int j = 0; j < m; j++)
                {
                    v.Add(new Vector3(pts[j].x * c, pts[j].y, pts[j].x * s));
                    uv.Add(new Vector2(i / (float)seg, j / (float)(m - 1)));
                    n.Add(Vector3.zero);
                }
            }
            for (int i = 0; i < seg; i++)
                for (int j = 0; j < m - 1; j++)
                {
                    int a = i * m + j, b = (i + 1) * m + j;
                    t.AddRange(new[] { a, a + 1, b, b, a + 1, b + 1 });
                }
            var mesh = Finish("lathe", v, n, uv, t);
            mesh.RecalculateNormals();
            return mesh;
        }

        // flat polygon in xy, extruded along z by depth (centred). fan from the centroid, fine for star-shaped outlines
        public static Mesh Extrude(Vector2[] poly, float depth)
        {
            var v = new List<Vector3>(); var n = new List<Vector3>(); var uv = new List<Vector2>(); var t = new List<int>();
            // make the outline counter clockwise so the windings below come out facing outward
            float area = 0;
            for (int i = 0; i < poly.Length; i++) { var a0 = poly[i]; var a1 = poly[(i + 1) % poly.Length]; area += a0.x * a1.y - a1.x * a0.y; }
            if (area < 0) { poly = (Vector2[])poly.Clone(); System.Array.Reverse(poly); }
            Vector2 cen = Vector2.zero;
            foreach (var p in poly) cen += p;
            cen /= poly.Length;
            float h = depth * 0.5f;
            foreach (var side in new[] { 1f, -1f })
            {
                int c = v.Count;
                v.Add(new Vector3(cen.x, cen.y, h * side)); n.Add(Vector3.forward * side); uv.Add(cen * 0.25f);
                foreach (var p in poly) { v.Add(new Vector3(p.x, p.y, h * side)); n.Add(Vector3.forward * side); uv.Add(p * 0.25f); }
                for (int i = 0; i < poly.Length; i++)
                {
                    int a = c + 1 + i, b = c + 1 + (i + 1) % poly.Length;
                    if (side > 0) t.AddRange(new[] { c, a, b }); else t.AddRange(new[] { c, b, a });
                }
            }
            for (int i = 0; i < poly.Length; i++)
            {
                var p0 = poly[i]; var p1 = poly[(i + 1) % poly.Length];
                var e = (p1 - p0);
                var nn = new Vector3(e.y, -e.x, 0).normalized;
                int c = v.Count;
                v.Add(new Vector3(p0.x, p0.y, h)); v.Add(new Vector3(p1.x, p1.y, h)); v.Add(new Vector3(p1.x, p1.y, -h)); v.Add(new Vector3(p0.x, p0.y, -h));
                for (int k = 0; k < 4; k++) n.Add(nn);
                float len = e.magnitude * 0.25f;
                uv.Add(new Vector2(0, 0)); uv.Add(new Vector2(len, 0)); uv.Add(new Vector2(len, depth)); uv.Add(new Vector2(0, depth));
                t.AddRange(new[] { c, c + 2, c + 1, c, c + 3, c + 2 });
            }
            return Finish("extrude", v, n, uv, t);
        }

        public static Mesh Quad(float w, float h)
        {
            var v = new List<Vector3> { new Vector3(-w / 2, -h / 2), new Vector3(w / 2, -h / 2), new Vector3(w / 2, h / 2), new Vector3(-w / 2, h / 2) };
            var n = new List<Vector3> { Vector3.back, Vector3.back, Vector3.back, Vector3.back };
            var uv = new List<Vector2> { new Vector2(0, 0), new Vector2(1, 0), new Vector2(1, 1), new Vector2(0, 1) };
            return Finish("quad", v, n, uv, new List<int> { 0, 2, 1, 0, 3, 2 });
        }

        public static Mesh Ring(float inner, float outer, int seg)
        {
            var v = new List<Vector3>(); var n = new List<Vector3>(); var uv = new List<Vector2>(); var t = new List<int>();
            for (int i = 0; i <= seg; i++)
            {
                float a = i / (float)seg * Mathf.PI * 2f;
                var d = new Vector3(Mathf.Cos(a), Mathf.Sin(a), 0);
                v.Add(d * inner); v.Add(d * outer);
                n.Add(Vector3.back); n.Add(Vector3.back);
                uv.Add(new Vector2(i / (float)seg, 0)); uv.Add(new Vector2(i / (float)seg, 1));
            }
            for (int i = 0; i < seg; i++)
            {
                int a = i * 2;
                t.AddRange(new[] { a, a + 3, a + 1, a, a + 2, a + 3 });
            }
            return Finish("ring", v, n, uv, t);
        }

        static Mesh Finish(string name, List<Vector3> v, List<Vector3> n, List<Vector2> uv, List<int> t)
        {
            var m = new Mesh { name = name, indexFormat = v.Count > 65000 ? IndexFormat.UInt32 : IndexFormat.UInt16 };
            m.SetVertices(v); m.SetNormals(n); m.SetUVs(0, uv); m.SetTriangles(t, 0);
            m.RecalculateBounds();
            return m;
        }
    }
}
