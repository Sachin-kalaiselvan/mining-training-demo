using UnityEngine;

namespace Mining.UI
{
    // keeps a panel floating low and to the left like a clipboard you carry.
    // only re-centres when you turn away from it, so it doesn't swim while you read
    public class Clipboard : MonoBehaviour
    {
        public Vector3 Offset = new Vector3(-0.22f, -0.32f, 0.62f);
        float _yaw;
        bool _init;

        void LateUpdate()
        {
            var app = MiningApp.I;
            var head = app ? app.Head : Camera.main ? Camera.main.transform : null;
            if (!head) return;
            float hy = head.eulerAngles.y;
            if (!_init) { _yaw = hy; _init = true; }
            if (Mathf.Abs(Mathf.DeltaAngle(_yaw, hy)) > 40f) _yaw = Mathf.MoveTowardsAngle(_yaw, hy, 160f * Time.deltaTime);
            var rot = Quaternion.Euler(0, _yaw, 0);
            var target = head.position + rot * Offset;
            float k = 1 - Mathf.Exp(-8f * Time.deltaTime);
            transform.position = Vector3.Lerp(transform.position, target, k);
            var look = Quaternion.LookRotation(transform.position - head.position);
            transform.rotation = Quaternion.Slerp(transform.rotation, look, k);
        }

        public void Snap()
        {
            _init = false;
            LateUpdate();
            var head = MiningApp.I ? MiningApp.I.Head : null;
            if (!head) return;
            transform.position = head.position + Quaternion.Euler(0, head.eulerAngles.y, 0) * Offset;
        }
    }
}
