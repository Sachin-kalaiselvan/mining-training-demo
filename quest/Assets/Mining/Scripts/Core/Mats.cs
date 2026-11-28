using System.Collections.Generic;
using UnityEngine;

namespace Mining
{
    // the base materials live as assets (made by Mining > 2) so the urp shader variants
    // we need survive stripping. everything at runtime is a copy of one of these
    [CreateAssetMenu(menuName = "Mining/Material Library")]
    public class MatLib : ScriptableObject
    {
        public Material lit;          // urp lit, opaque, normal map keyword on
        public Material litEmissive;  // urp lit, emission keyword on
        public Material litTransparent;
        public Material unlit;
        public Material unlitTransparent;
        public Material unlitDoubleSided; // sky dome
        public TMPro.TMP_FontAsset font;
    }

    public static class Mats
    {
        public static MatLib Lib;
        static readonly Dictionary<string, Material> _cache = new Dictionary<string, Material>();
        static readonly int BaseColor = Shader.PropertyToID("_BaseColor"), BaseMap = Shader.PropertyToID("_BaseMap"),
            Metallic = Shader.PropertyToID("_Metallic"), Smooth = Shader.PropertyToID("_Smoothness"),
            Bump = Shader.PropertyToID("_BumpMap"), BumpScale = Shader.PropertyToID("_BumpScale"),
            Emission = Shader.PropertyToID("_EmissionColor");

        static Material From(Material src, string name)
        {
            var m = new Material(src) { name = name };
            return m;
        }

        public static Material Lit(string key, Color color, Texture2D map = null, float metallic = 0, float smooth = 0.3f, Texture2D normal = null, float bump = 1f, Vector2? tiling = null)
        {
            if (_cache.TryGetValue(key, out var hit)) return hit;
            var m = From(Lib.lit, key);
            m.SetColor(BaseColor, color);
            if (map) { m.SetTexture(BaseMap, map); m.SetTextureScale(BaseMap, tiling ?? Vector2.one); }
            m.SetFloat(Metallic, metallic);
            m.SetFloat(Smooth, smooth);
            if (normal) { m.SetTexture(Bump, normal); m.SetTextureScale(Bump, tiling ?? Vector2.one); m.SetFloat(BumpScale, bump); }
            else m.SetTexture(Bump, null);
            return _cache[key] = m;
        }

        public static Material Paint(string key, Color c, float wear, int seed, float tile = 1f) =>
            Lit(key, Color.white, Tex.Paint(c, wear, seed), 0.15f, 0.45f, null, 1, Vector2.one * tile);

        public static Material Glow(string key, Color color, Color emission, float intensity = 1f)
        {
            if (_cache.TryGetValue(key, out var hit)) return hit;
            var m = From(Lib.litEmissive, key);
            m.SetColor(BaseColor, color);
            m.SetColor(Emission, emission * intensity);
            m.EnableKeyword("_EMISSION");
            m.globalIlluminationFlags = MaterialGlobalIlluminationFlags.RealtimeEmissive;
            return _cache[key] = m;
        }

        // separate instance per caller, for things that animate their colour
        public static Material GlowInstance(string name, Color color, Color emission)
        {
            var m = From(Lib.litEmissive, name);
            m.SetColor(BaseColor, color);
            m.SetColor(Emission, emission);
            m.EnableKeyword("_EMISSION");
            return m;
        }

        public static void SetEmission(Material m, Color c) => m.SetColor(Emission, c);

        public static Material Clear(string key, Color color, float smooth = 0.95f)
        {
            if (_cache.TryGetValue(key, out var hit)) return hit;
            var m = From(Lib.litTransparent, key);
            m.SetColor(BaseColor, color);
            m.SetFloat(Smooth, smooth);
            return _cache[key] = m;
        }

        public static Material Flat(string key, Color color, bool transparent = false, Texture2D map = null)
        {
            if (_cache.TryGetValue(key, out var hit)) return hit;
            var m = From(transparent ? Lib.unlitTransparent : Lib.unlit, key);
            m.SetColor(BaseColor, color);
            if (map) m.SetTexture(BaseMap, map);
            return _cache[key] = m;
        }

        public static Material Sky()
        {
            if (_cache.TryGetValue("sky", out var hit)) return hit;
            var m = From(Lib.unlitDoubleSided, "sky");
            m.SetColor(BaseColor, Color.white);
            m.SetTexture(BaseMap, Tex.Sky());
            return _cache["sky"] = m;
        }
    }
}
