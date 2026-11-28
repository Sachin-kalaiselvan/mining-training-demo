using System.Collections;
using UnityEngine;

namespace Mining
{
    // black quad just in front of the eyes. used between scenes and for the CO blackout
    public class ScreenFader : MonoBehaviour
    {
        [SerializeField] Camera _cam;
        Material _mat;
        MeshRenderer _mr;
        float _alpha;
        float _extra; // held darkening, e.g. CO dose

        void Awake()
        {
            if (!_cam) _cam = Camera.main;
        }

        void EnsureQuad()
        {
            if (_mr) return;
            var go = new GameObject("Fade");
            go.transform.SetParent(_cam.transform, false);
            go.transform.localPosition = new Vector3(0, 0, _cam.nearClipPlane + 0.02f);
            go.transform.localScale = Vector3.one * 0.6f;
            go.AddComponent<MeshFilter>().sharedMesh = Shapes.Quad(1, 1);
            _mr = go.AddComponent<MeshRenderer>();
            _mat = new Material(Mats.Lib.unlitTransparent) { renderQueue = 4000 };
            _mr.sharedMaterial = _mat;
            Apply();
        }

        public IEnumerator Fade(float to, float secs)
        {
            EnsureQuad();
            float from = _alpha, t = 0;
            while (t < secs)
            {
                t += Time.unscaledDeltaTime;
                _alpha = Mathf.Lerp(from, to, Mathf.SmoothStep(0, 1, t / secs));
                Apply();
                yield return null;
            }
            _alpha = to;
            Apply();
        }

        public void SetHold(float a, Color tint)
        {
            EnsureQuad();
            _extra = a;
            _tint = tint;
            Apply();
        }

        Color _tint = Color.black;

        void Apply()
        {
            float a = Mathf.Max(_alpha, _extra);
            var c = _alpha >= _extra ? Color.black : _tint;
            c.a = a;
            _mat.SetColor("_BaseColor", c);
            _mr.enabled = a > 0.001f;
        }
    }
}
