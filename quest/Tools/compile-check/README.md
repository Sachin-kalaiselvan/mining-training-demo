# compile check

compiles the quest project + the packages it uses with plain dotnet, no unity editor or licence needed. catches api mistakes before you open unity.

needs: dotnet 8 sdk, the Unity 6000.3.29f1 linux editor extracted somewhere (only `Editor/Data/Managed` and `Editor/Data/Resources/PackageManager` get used), and the package tarballs from download.packages.unity.com unpacked. paths are at the top of `gen.py`.

```
# urp stub first (urp itself drags in burst codegen, so it's stubbed)
cd urpstub && dotnet build    # needs a csproj pointing at the UnityEngine dlls, see gen.py for the pattern
python3 gen.py /tmp/rt runtime && (cd /tmp/rt/Mining.Runtime && dotnet build)
python3 gen.py /tmp/ed editor  && (cd /tmp/ed/Mining.Editor && dotnet build)
cd tests && dotnet test        # scoring + records unit tests
```

shaders and scenes aren't checked here, only unity can do that.
