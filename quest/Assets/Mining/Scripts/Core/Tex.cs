using System;
using System.Collections.Generic;
using UnityEngine;

namespace Mining
{
    public static class Noise
    {
        static float Hash(int x, int y, int seed)
        {
            unchecked
            {
                uint h = (uint)(x * 374761393 + y * 668265263 + seed * 1442695041);
                h = (h ^ (h >> 13)) * 1274126177u;
                return (h ^ (h >> 16)) / 4294967295f;
            }
        }

        public static float Hash01(int x, int y, int seed) => Hash(x, y, seed);

        static float Smooth(float t) => t * t * (3 - 2 * t);

        // tileable value noise
        static float Value(float x, float y, int period, int seed)
        {
            int xi = Mathf.FloorToInt(x), yi = Mathf.FloorToInt(y);
            float xf = Smooth(x - xi), yf = Smooth(y - yi);
            int W(int v) => ((v % period) + period) % period;
            float a = Hash(W(xi), W(yi), seed), b = Hash(W(xi + 1), W(yi), seed);
            float c = Hash(W(xi), W(yi + 1), seed), d = Hash(W(xi + 1), W(yi + 1), seed);
            return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
        }

        public static float Fbm(float u, float v, int baseF, int octaves, int seed)
        {
            float sum = 0, amp = 0.5f; int f = Math.Max(1, baseF);
            for (int i = 0; i < octaves; i++)
            {
                sum += amp * Value(u * f, v * f, f, seed + i * 17);
                f *= 2; amp *= 0.5f;
            }
            return sum;
        }
    }

    // procedural textures, generated once and cached. same recipes as the web build
    public static class Tex
    {
        const int Size = 256; // plenty on a quest panel at these distances
        static readonly Dictionary<string, Texture2D> _cache = new Dictionary<string, Texture2D>();

        delegate Color Px(float u, float v);

        static Texture2D Make(string key, Px fn, bool linear = false, int size = Size)
        {
            if (_cache.TryGetValue(key, out var hit) && hit) return hit;
            var t = new Texture2D(size, size, TextureFormat.RGBA32, true, linear) { name = key, wrapMode = TextureWrapMode.Repeat, filterMode = FilterMode.Trilinear, anisoLevel = 4 };
            var px = new Color32[size * size];
            for (int y = 0; y < size; y++)
                for (int x = 0; x < size; x++)
                    px[y * size + x] = fn(x / (float)size, y / (float)size);
            t.SetPixels32(px);
            t.Apply(true, true);
            return _cache[key] = t;
        }

        // tangent space normal map from a height function
        static Texture2D Normal(string key, Func<float, float, float> h, float strength)
        {
            if (_cache.TryGetValue(key, out var hit) && hit) return hit;
            const int s = Size;
            var hs = new float[s * s];
            for (int y = 0; y < s; y++) for (int x = 0; x < s; x++) hs[y * s + x] = h(x / (float)s, y / (float)s);
            var t = new Texture2D(s, s, TextureFormat.RGBA32, true, true) { name = key, wrapMode = TextureWrapMode.Repeat, filterMode = FilterMode.Trilinear, anisoLevel = 4 };
            var px = new Color32[s * s];
            // android reads normals as rgb, desktop urp unpacks from ag. pack for whichever we run on
            bool rgb = Application.isMobilePlatform;
            for (int y = 0; y < s; y++)
                for (int x = 0; x < s; x++)
                {
                    float dx = hs[y * s + (x + 1) % s] - hs[y * s + (x - 1 + s) % s];
                    float dy = hs[((y + 1) % s) * s + x] - hs[((y - 1 + s) % s) * s + x];
                    var n = new Vector3(-dx * strength, -dy * strength, 1).normalized;
                    byte nx = (byte)((n.x * 0.5f + 0.5f) * 255), ny = (byte)((n.y * 0.5f + 0.5f) * 255), nz = (byte)((n.z * 0.5f + 0.5f) * 255);
                    px[y * s + x] = rgb ? new Color32(nx, ny, nz, 255) : new Color32(255, ny, nz, nx);
                }
            t.SetPixels32(px);
            t.Apply(true, true);
            return _cache[key] = t;
        }

        static byte B(float v) => (byte)Mathf.Clamp(v, 0, 255);
        static Color32 C(float r, float g, float b) => new Color32(B(r), B(g), B(b), 255);

        // worn paint: dust low, chips of bare steel. alpha = smoothness for the metallic map
        public static Texture2D Paint(Color baseCol, float wear, int seed)
        {
            float r = baseCol.r * 255, g = baseCol.g * 255, b = baseCol.b * 255;
            float th = 0.8f - wear * 0.05f;
            return Make($"paint{baseCol}{wear}{seed}", (u, v) =>
            {
                float d = Noise.Fbm(u, v, 3, 5, seed);
                float ch = Noise.Fbm(u, v, 8, 4, seed + 3);
                float streak = Noise.Fbm(u * 6, v * 0.4f, 2, 3, seed + 9);
                if (ch > th) { float s = 90 + d * 50; return C(s, s * 0.97f, s * 0.93f); }
                float dust = Mathf.Max(0, d - 0.55f) * wear * 1.1f;
                float k = Mathf.Max(0.4f, 0.82f + d * 0.3f - streak * 0.15f * wear);
                return C(r * k * (1 - dust) + 150 * dust, g * k * (1 - dust) + 128 * dust, b * k * (1 - dust) + 100 * dust);
            });
        }

        public static Texture2D Rubber() => Make("rubber", (u, v) =>
        {
            float k = 22 + Noise.Fbm(u, v, 16, 3, 4) * 18;
            return C(k, k, k + 2);
        });

        static float RockH(float u, float v) =>
            (1 - Mathf.Abs(Noise.Fbm(u, v, 4, 5, 31) * 2 - 1)) * 0.6f + Noise.Fbm(u, v, 16, 3, 7) * 0.4f;

        public static Texture2D Rock(Color tint) => Make($"rock{tint}", (u, v) =>
        {
            float h = RockH(u, v);
            float vein = Noise.Fbm(u * 0.5f, v * 2, 3, 4, 77);
            float k = 0.55f + h * 0.6f;
            float ore = vein > 0.62f ? 1 : 0;
            return C(tint.r * 255 * k + ore * 20, tint.g * 255 * k + ore * 12, tint.b * 255 * k - ore * 6);
        });

        public static Texture2D RockNormal() => Normal("rockN", RockH, 6f);

        static float GroundH(float u, float v) => Noise.Fbm(u, v, 12, 4, 93) * 0.7f + Noise.Hash01((int)(u * Size), (int)(v * Size), 91) * 0.3f;

        public static Texture2D Ground() => Make("ground", (u, v) =>
        {
            float n = Noise.Fbm(u, v, 5, 6, 90);
            float grit = Noise.Hash01((int)(u * Size), (int)(v * Size), 91);
            float rut = Mathf.Pow(Mathf.Abs(Mathf.Sin(u * Mathf.PI * 4 + Noise.Fbm(u, v, 2, 2, 92) * 2)), 12) * 0.12f;
            float k = 0.62f + n * 0.4f + (grit - 0.5f) * 0.18f - rut;
            return C(150 * k, 122 * k, 92 * k);
        });

        public static Texture2D GroundNormal() => Normal("groundN", GroundH, 3f);

        public static Texture2D Concrete(Color tint) => Make($"concrete{tint}", (u, v) =>
        {
            float n = Noise.Fbm(u, v, 6, 6, 50);
            float stain = Noise.Fbm(u, v, 2, 3, 51);
            float k = 0.7f + n * 0.45f - Mathf.Max(0, stain - 0.55f) * 0.6f;
            return C(tint.r * 255 * k, tint.g * 255 * k, tint.b * 255 * k);
        });

        public static Texture2D Steel() => Make("steel", (u, v) =>
        {
            float k = 150 + Noise.Fbm(u * 0.2f, v * 12, 4, 3, 60) * 50;
            return C(k, k, k + 4);
        });

        public static Texture2D Hazard() => Make("hazard", (u, v) =>
        {
            bool s = Mathf.FloorToInt((u + v) * 8) % 2 == 0;
            float k = 0.8f + Noise.Fbm(u, v, 6, 3, 70) * 0.25f;
            return s ? C(235 * k, 180 * k, 20 * k) : C(30 * k, 30 * k, 30 * k);
        });

        public static Texture2D Reflective() => Make("reflective", (u, v) =>
        {
            bool s = Mathf.FloorToInt((u * 2 + Mathf.Abs(v - 0.5f) * 2) * 3) % 2 == 0;
            return s ? C(240, 240, 235) : C(36, 130, 70);
        }, false, 64);

        // vertical gradient for the sky dome, v=0 at the horizon band
        public static Texture2D Sky() => Make("sky", (u, v) =>
        {
            var low = new Color(0.82f, 0.70f, 0.56f); var mid = new Color(0.86f, 0.78f, 0.68f); var high = new Color(0.47f, 0.60f, 0.72f);
            var c = v < 0.5f ? low : Color.Lerp(mid, high, Mathf.SmoothStep(0, 1, (v - 0.5f) * 2f));
            return C(c.r * 255, c.g * 255, c.b * 255);
        }, false, 64);

        public static Texture2D Circle() => Make("circle", (u, v) =>
        {
            float d = Vector2.Distance(new Vector2(u, v), new Vector2(0.5f, 0.5f));
            byte a = (byte)(Mathf.Clamp01((0.5f - d) * 64f) * 255);
            return new Color32(255, 255, 255, a);
        }, false, 128);
    }
}
