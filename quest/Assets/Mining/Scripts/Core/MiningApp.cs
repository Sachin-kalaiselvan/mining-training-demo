using System.Collections;
using Mining.Logic;
using Unity.XR.CoreUtils;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace Mining
{
    // lives in Bootstrap with the rig. loads one module scene at a time on top of it
    public class MiningApp : MonoBehaviour
    {
        public static MiningApp I { get; private set; }

        [SerializeField] MatLib _lib;
        [SerializeField] XROrigin _origin;
        [SerializeField] ScreenFader _fader;
        [SerializeField] string _firstScene = "Hub";

        public XROrigin Origin => _origin;
        public Transform Head => _origin ? _origin.Camera.transform : Camera.main.transform;
        public Transform LeftHand { get; private set; }
        public Transform RightHand { get; private set; }
        public Records Records { get; private set; }
        public bool Busy { get; private set; }

        string _current;
        const string PrefsKey = "mining.records.v1";

        void Awake()
        {
            if (I != null) { Destroy(gameObject); return; }
            I = this;
            Mats.Lib = _lib;
            LoadRecords();
            if (_origin)
            {
                foreach (var t in _origin.GetComponentsInChildren<Transform>(true))
                {
                    if (t.name == "Left Controller") LeftHand = t;
                    if (t.name == "Right Controller") RightHand = t;
                }
            }
            Application.targetFrameRate = 90;
        }

        IEnumerator Start()
        {
            yield return null;
            Load(_firstScene);
        }

        public void Load(string scene)
        {
            if (Busy) return;
            StartCoroutine(Switch(scene));
        }

        IEnumerator Switch(string scene)
        {
            Busy = true;
            if (_fader) yield return _fader.Fade(1f, 0.35f);
            if (!string.IsNullOrEmpty(_current))
            {
                var unload = SceneManager.UnloadSceneAsync(_current);
                while (unload != null && !unload.isDone) yield return null;
            }
            var load = SceneManager.LoadSceneAsync(scene, LoadSceneMode.Additive);
            while (!load.isDone) yield return null;
            _current = scene;
            var s = SceneManager.GetSceneByName(scene);
            SceneManager.SetActiveScene(s);

            ModuleBase module = null;
            foreach (var root in s.GetRootGameObjects())
            {
                module = root.GetComponentInChildren<ModuleBase>();
                if (module) break;
            }
            if (module)
            {
                module.Build();
                PlaceRig(module.StartPosition, module.StartYaw);
            }
            else Debug.LogError($"[mining] no ModuleBase in {scene}");
            yield return null; // let a frame render behind the fade so nothing pops
            if (_fader) yield return _fader.Fade(0f, 0.5f);
            Busy = false;
            if (module) module.Begin();
        }

        public void PlaceRig(Vector3 feet, float yaw)
        {
            if (!_origin) return;
            var cc = _origin.GetComponent<CharacterController>();
            if (cc) cc.enabled = false;
            var cam = _origin.Camera.transform;
            float current = cam.eulerAngles.y;
            _origin.RotateAroundCameraUsingOriginUp(Mathf.DeltaAngle(current, yaw));
            float eye = cam.position.y - _origin.transform.position.y;
            _origin.MoveCameraToWorldLocation(feet + Vector3.up * eye);
            var p = _origin.transform.position;
            _origin.transform.position = new Vector3(p.x, feet.y, p.z);
            if (cc) cc.enabled = true;
            Physics.SyncTransforms();
        }

        // records ------------------------------------------------------------
        void LoadRecords()
        {
            var json = PlayerPrefs.GetString(PrefsKey, "");
            Records = string.IsNullOrEmpty(json) ? new Records() : (JsonUtility.FromJson<Records>(json) ?? new Records());
        }

        public void Save(Attempt a)
        {
            a.at = System.DateTimeOffset.UtcNow.ToUnixTimeSeconds();
            Records.Add(a);
            PlayerPrefs.SetString(PrefsKey, JsonUtility.ToJson(Records));
            PlayerPrefs.Save();
        }

        public void ClearRecords()
        {
            Records = new Records { trainee = Records.trainee };
            PlayerPrefs.SetString(PrefsKey, JsonUtility.ToJson(Records));
            PlayerPrefs.Save();
        }
    }

    // each module scene has one of these at its root. it builds its own content at load
    public abstract class ModuleBase : MonoBehaviour
    {
        public abstract Vector3 StartPosition { get; }
        public abstract float StartYaw { get; }
        public abstract void Build();
        public virtual void Begin() { }
    }
}
