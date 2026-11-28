using System;
using UnityEngine;
using UnityEngine.UI;
using UnityEngine.XR.Interaction.Toolkit.UI;

namespace Mining.UI
{
    // round pulsing point you aim at and pull the trigger on. faces the head
    public class Marker : MonoBehaviour
    {
        Image _ring, _dot;
        RectTransform _rt;
        Color _color = Pal.HiVis;
        bool _done, _selected;
        float _phase;

        public static Marker Create(Transform parent, Vector3 pos, Action onClick)
        {
            var go = new GameObject("Marker", typeof(RectTransform));
            go.transform.SetParent(parent, false);
            go.transform.localPosition = pos;
            var canvas = go.AddComponent<Canvas>();
            canvas.renderMode = RenderMode.WorldSpace;
            canvas.sortingOrder = 5;
            go.AddComponent<TrackedDeviceGraphicRaycaster>();
            var rt = (RectTransform)go.transform;
            rt.sizeDelta = new Vector2(300, 300);
            rt.localScale = Vector3.one * 0.001f;
            var m = go.AddComponent<Marker>();
            m._rt = rt;
            m._phase = UnityEngine.Random.value * 6f;

            var sprite = Sprite.Create(Tex.Circle(), new Rect(0, 0, 128, 128), new Vector2(0.5f, 0.5f), 100);
            // generous hit area, invisible
            var hit = go.AddComponent<Image>(); hit.sprite = sprite; hit.color = new Color(1, 1, 1, 0.001f);
            var b = go.AddComponent<Button>(); b.transition = Selectable.Transition.None; b.onClick.AddListener(() => onClick());

            m._ring = Child(rt, sprite, 220);
            var hole = Child(m._ring.rectTransform, sprite, 160); hole.color = new Color(0, 0, 0, 0.35f);
            m._dot = Child(rt, sprite, 90);
            m.Refresh();
            return m;
        }

        static Image Child(RectTransform parent, Sprite s, float size)
        {
            var r = WorldPanel.NewRect("c", parent);
            r.sizeDelta = new Vector2(size, size);
            var i = r.gameObject.AddComponent<Image>();
            i.sprite = s; i.raycastTarget = false;
            return i;
        }

        public void SetState(bool done, Color color, bool selected)
        {
            _done = done; _color = color; _selected = selected;
            Refresh();
        }

        void Refresh()
        {
            if (!_ring) return;
            _ring.color = _color;
            _dot.color = _selected ? Color.white : _color;
        }

        void LateUpdate()
        {
            var head = MiningApp.I ? MiningApp.I.Head : Camera.main ? Camera.main.transform : null;
            if (head)
            {
                transform.rotation = Quaternion.LookRotation(transform.position - head.position);
                // stay a readable size at any distance
                float d = Vector3.Distance(transform.position, head.position);
                float pulse = _done ? 1 : 1 + Mathf.Sin(Time.time * 3 + _phase) * 0.12f;
                float s = Mathf.Clamp(d * 0.07f, 0.12f, 0.5f) * (_selected ? 1.3f : 1f) * pulse;
                _rt.localScale = Vector3.one * (s / 300f);
            }
        }
    }
}
