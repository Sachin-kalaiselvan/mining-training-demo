using System;
using System.Collections;
using TMPro;
using UnityEngine;
using UnityEngine.Events;
using UnityEngine.UI;
using UnityEngine.XR.Interaction.Toolkit.UI;

namespace Mining.UI
{
    public static class Pal
    {
        public static readonly Color Shaft = Hex("#1e2328"), Rock = Hex("#3b4249"), Concrete = Hex("#dcdfdc"), Concrete2 = Hex("#eef0ee"),
            Line = Hex("#c2c6c3"), Ink = Hex("#1b1f23"), Ink2 = Hex("#4d555d"), HiVis = Hex("#f2b705"), Go = Hex("#2e8b57"), Stop = Hex("#c8372d"), Warn = Hex("#e07b16");
        public static Color Hex(string h) { ColorUtility.TryParseHtmlString(h, out var c); return c; }
    }

    // world space panel built from code. 1 canvas unit = 1 mm
    public class WorldPanel : MonoBehaviour
    {
        public RectTransform Content { get; private set; }
        CanvasGroup _group;
        Image _bg;
        Coroutine _anim;
        Vector2 _home;

        public static WorldPanel Create(string name, Transform parent, Vector2 sizeMm, bool dark = false)
        {
            var go = new GameObject(name, typeof(RectTransform));
            go.transform.SetParent(parent, false);
            var canvas = go.AddComponent<Canvas>();
            canvas.renderMode = RenderMode.WorldSpace;
            go.AddComponent<CanvasScaler>().dynamicPixelsPerUnit = 3;
            go.AddComponent<TrackedDeviceGraphicRaycaster>();
            var rt = (RectTransform)go.transform;
            rt.sizeDelta = sizeMm;
            rt.localScale = Vector3.one * 0.001f;
            var p = go.AddComponent<WorldPanel>();
            p._group = go.AddComponent<CanvasGroup>();

            p._bg = go.AddComponent<Image>();
            p._bg.color = dark ? new Color(0.118f, 0.137f, 0.157f, 0.94f) : Pal.Concrete;

            // hi-vis strip along the top, same as the web panels
            var strip = NewRect("Strip", rt);
            strip.anchorMin = new Vector2(0, 1); strip.anchorMax = new Vector2(1, 1); strip.pivot = new Vector2(0.5f, 1);
            strip.sizeDelta = new Vector2(0, 8); strip.anchoredPosition = Vector2.zero;
            strip.gameObject.AddComponent<Image>().color = Pal.HiVis;

            var content = NewRect("Content", rt);
            content.anchorMin = Vector2.zero; content.anchorMax = Vector2.one;
            content.offsetMin = new Vector2(28, 24); content.offsetMax = new Vector2(-28, -32);
            var v = content.gameObject.AddComponent<VerticalLayoutGroup>();
            v.spacing = 12; v.childControlHeight = true; v.childControlWidth = true; v.childForceExpandHeight = false; v.childForceExpandWidth = true;
            p.Content = content;
            p._home = content.anchoredPosition;
            return p;
        }

        public static RectTransform NewRect(string name, Transform parent)
        {
            var go = new GameObject(name, typeof(RectTransform));
            go.transform.SetParent(parent, false);
            return (RectTransform)go.transform;
        }

        public void Clear()
        {
            for (int i = Content.childCount - 1; i >= 0; i--) Destroy(Content.GetChild(i).gameObject);
        }

        public TextMeshProUGUI Text(string s, float size = 28, Color? color = null, FontStyles style = FontStyles.Normal, Transform parent = null)
        {
            var rt = NewRect("Text", parent ? parent : Content);
            var t = rt.gameObject.AddComponent<TextMeshProUGUI>();
            if (Mats.Lib && Mats.Lib.font) t.font = Mats.Lib.font;
            t.text = s; t.fontSize = size; t.color = color ?? Pal.Ink; t.fontStyle = style;
            t.textWrappingMode = TextWrappingModes.Normal;
            t.raycastTarget = false;
            return t;
        }

        public TextMeshProUGUI Title(string s) => Text(s, 46, Pal.Ink, FontStyles.Bold);
        public TextMeshProUGUI Kicker(string s, Color? c = null) => Text(s, 24, c ?? Pal.Ink2, FontStyles.Bold);

        public Button Button(string label, Color bg, UnityAction onClick, float height = 76, Transform parent = null, Color? fg = null)
        {
            var rt = NewRect("Button " + label, parent ? parent : Content);
            var le = rt.gameObject.AddComponent<LayoutElement>();
            le.preferredHeight = height; le.minHeight = height; le.flexibleWidth = 1;
            var img = rt.gameObject.AddComponent<Image>();
            img.color = Color.white;
            var b = rt.gameObject.AddComponent<Button>();
            var cb = b.colors;
            cb.normalColor = bg; cb.highlightedColor = Color.Lerp(bg, Color.white, 0.18f); cb.pressedColor = Color.Lerp(bg, Color.black, 0.2f);
            cb.selectedColor = bg; cb.disabledColor = new Color(bg.r, bg.g, bg.b, 0.35f); cb.fadeDuration = 0.12f;
            b.colors = cb;
            b.targetGraphic = img;
            b.onClick.AddListener(onClick);
            var t = Text(label, 30, fg ?? (bg == Pal.HiVis ? Pal.Ink : Color.white), FontStyles.Bold, rt);
            t.alignment = TextAlignmentOptions.Center;
            var trt = t.rectTransform; trt.anchorMin = Vector2.zero; trt.anchorMax = Vector2.one; trt.offsetMin = new Vector2(12, 0); trt.offsetMax = new Vector2(-12, 0);
            rt.gameObject.AddComponent<PressBounce>();
            return b;
        }

        public RectTransform Row(float spacing = 12)
        {
            var rt = NewRect("Row", Content);
            var h = rt.gameObject.AddComponent<HorizontalLayoutGroup>();
            h.spacing = spacing; h.childControlHeight = true; h.childControlWidth = true; h.childForceExpandWidth = true; h.childForceExpandHeight = false;
            return rt;
        }

        public Image Meter(float value, Color fill, float height = 14)
        {
            var rt = NewRect("Meter", Content);
            rt.gameObject.AddComponent<LayoutElement>().preferredHeight = height;
            rt.gameObject.AddComponent<Image>().color = new Color(0, 0, 0, 0.1f);
            var f = NewRect("Fill", rt);
            f.anchorMin = Vector2.zero; f.anchorMax = new Vector2(Mathf.Clamp01(value), 1); f.offsetMin = f.offsetMax = Vector2.zero;
            var img = f.gameObject.AddComponent<Image>();
            img.color = fill;
            return img;
        }

        public static void SetMeter(Image fill, float v) => fill.rectTransform.anchorMax = new Vector2(Mathf.Clamp01(v), 1);

        public void Space(float h) => NewRect("Space", Content).gameObject.AddComponent<LayoutElement>().preferredHeight = h;

        // entrance: rise + fade. every panel change goes through this so the trainee sees what changed
        public void Show()
        {
            gameObject.SetActive(true);
            if (_anim != null) StopCoroutine(_anim);
            _anim = StartCoroutine(Enter());
        }

        public void Pulse()
        {
            if (!gameObject.activeInHierarchy) return;
            if (_anim != null) StopCoroutine(_anim);
            _anim = StartCoroutine(Enter(0.25f));
        }

        IEnumerator Enter(float secs = 0.4f)
        {
            float t = 0;
            var c = Content;
            var home = _home;
            while (t < secs)
            {
                t += Time.deltaTime;
                float k = 1 - Mathf.Pow(1 - Mathf.Clamp01(t / secs), 3);
                _group.alpha = k;
                c.anchoredPosition = home + new Vector2(0, -24 * (1 - k));
                yield return null;
            }
            _group.alpha = 1;
            c.anchoredPosition = home;
        }

        public void Hide() => gameObject.SetActive(false);
    }

    // little scale kick on press so buttons feel physical in the headset
    public class PressBounce : MonoBehaviour, UnityEngine.EventSystems.IPointerDownHandler, UnityEngine.EventSystems.IPointerEnterHandler, UnityEngine.EventSystems.IPointerExitHandler
    {
        float _target = 1, _s = 1;
        public void OnPointerDown(UnityEngine.EventSystems.PointerEventData e) { _s = 0.94f; }
        public void OnPointerEnter(UnityEngine.EventSystems.PointerEventData e) { _target = 1.03f; }
        public void OnPointerExit(UnityEngine.EventSystems.PointerEventData e) { _target = 1; }
        void Update()
        {
            _s = Mathf.Lerp(_s, _target, 1 - Mathf.Exp(-14 * Time.deltaTime));
            transform.localScale = Vector3.one * _s;
        }
    }
}
