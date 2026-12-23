#!/bin/sh
# Сборка LocalHost.apk без Gradle: aapt2 (ресурсы и манифест) + javac + d8 + apksig.
#
# Что нужно:
#   - JDK 17+ (javac, java, keytool);
#   - Android SDK (ANDROID_HOME / ANDROID_SDK_ROOT или ~/Android/Sdk) с
#     platforms/android-* и build-tools (aapt2, d8.jar, apksig.jar);
#   - либо пути, заданные переменными окружения:
#       ANDROID_JAR  — android.jar
#       R8JAR        — r8.jar или d8.jar
#       APKSIGJAR    — apksig.jar
#       AAPT2        — бинарник aapt2
#       AAPT2LIB     — папка с разделяемыми библиотеками aapt2 (если нужны)
#       KEYSTORE, STOREPASS — хранилище ключа и пароль (по умолчанию, если
#                             ключа нет, создаётся отладочный PKCS12).
#
# Использование: sh tools/build.sh [путь-к-APK]
set -e

ROOT=$(cd "$(dirname "$0")/.." && pwd)
OUT=${1:-$ROOT/LocalHost.apk}
WORK=${WORK:-$ROOT/build/work}
STOREPASS=${STOREPASS:-android}

# --- Ищем Android SDK ---
SDK=${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}
if [ -z "$SDK" ]; then
    for cand in "$HOME/Android/Sdk" "$HOME/Library/Android/sdk" /opt/android-sdk; do
        if [ -d "$cand" ]; then SDK="$cand"; fi
    done
fi

BT=""
PLAT=""
if [ -n "$SDK" ] && [ -d "$SDK" ]; then
    if [ -d "$SDK/build-tools" ]; then
        BT=$(ls -1 "$SDK/build-tools" 2>/dev/null | sort -V | tail -1)
    fi
    if [ -d "$SDK/platforms" ]; then
        PLAT=$(ls -1 "$SDK/platforms" 2>/dev/null | grep '^android-' | sort -V | tail -1)
    fi
fi

# --- Пути по умолчанию ---
# Запасной вариант для сборки на телефоне (готовые jar и aapt2 лежат вне проекта).
PHONE_TOOLS=/root/apk/tools
PHONE_AAPT2=/data/data/cat.narezany.margycode/cache/tmp/opencode/aapt/aapt2
PHONE_AAPT2LIB=/data/data/cat.narezany.margycode/cache/tmp/opencode/aapt/lib

if [ -z "$ANDROID_JAR" ]; then
    if [ -n "$PLAT" ] && [ -f "$SDK/platforms/$PLAT/android.jar" ]; then
        ANDROID_JAR="$SDK/platforms/$PLAT/android.jar"
    else
        ANDROID_JAR="$PHONE_TOOLS/android.jar"
    fi
fi
if [ -z "$R8JAR" ]; then
    if [ -n "$BT" ] && [ -f "$SDK/build-tools/$BT/lib/d8.jar" ]; then
        R8JAR="$SDK/build-tools/$BT/lib/d8.jar"
    elif [ -n "$BT" ] && [ -f "$SDK/build-tools/$BT/lib/r8.jar" ]; then
        R8JAR="$SDK/build-tools/$BT/lib/r8.jar"
    else
        R8JAR="$PHONE_TOOLS/r8.jar"
    fi
fi
if [ -z "$APKSIGJAR" ]; then
    if [ -n "$BT" ] && [ -f "$SDK/build-tools/$BT/lib/apksig.jar" ]; then
        APKSIGJAR="$SDK/build-tools/$BT/lib/apksig.jar"
    else
        APKSIGJAR="$PHONE_TOOLS/apksig.jar"
    fi
fi
if [ -z "$AAPT2" ]; then
    if [ -n "$BT" ] && [ -x "$SDK/build-tools/$BT/aapt2" ]; then
        AAPT2="$SDK/build-tools/$BT/aapt2"
    else
        AAPT2="$PHONE_AAPT2"
    fi
fi
if [ -z "$AAPT2LIB" ]; then
    if [ -n "$BT" ] && [ -d "$SDK/build-tools/$BT/lib64" ]; then
        AAPT2LIB="$SDK/build-tools/$BT/lib64"
    else
        AAPT2LIB="$PHONE_AAPT2LIB"
    fi
fi

for f in "$ANDROID_JAR" "$R8JAR" "$APKSIGJAR"; do
    if [ ! -f "$f" ]; then
        echo "Не найден обязательный файл: $f" >&2
        echo "Установите Android SDK (ANDROID_HOME) или задайте ANDROID_JAR, R8JAR, APKSIGJAR, AAPT2." >&2
        exit 1
    fi
done
if [ ! -x "$AAPT2" ]; then
    echo "Не найден aapt2: $AAPT2" >&2
    echo "Установите Android SDK build-tools или задайте AAPT2." >&2
    exit 1
fi

cd "$ROOT"
rm -rf build
mkdir -p build/classes build/dex build/gen build/reszip

echo "==> aapt2 compile"
LD_LIBRARY_PATH="$AAPT2LIB${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}" "$AAPT2" compile --dir res -o build/res.zip

echo "==> aapt2 link"
LD_LIBRARY_PATH="$AAPT2LIB${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}" "$AAPT2" link \
    -o build/base.apk \
    -I "$ANDROID_JAR" \
    --manifest AndroidManifest.xml \
    --java build/gen \
    -R build/res.zip \
    -A assets \
    --auto-add-overlay \
    --min-sdk-version 26 --target-sdk-version 34 \
    --version-code 1 --version-name 1.0.0

echo "==> javac"
javac --release 8 -encoding UTF-8 -nowarn -cp "$ANDROID_JAR" -d build/classes \
    $(find build/gen src -name '*.java')

echo "==> d8"
java -cp "$R8JAR" com.android.tools.r8.D8 \
    --min-api 26 --lib "$ANDROID_JAR" \
    --output build/dex \
    $(find build/classes -name '*.class')
cp build/dex/classes.dex build/classes.dex

echo "==> zip"
python3 tools/adddex.py build/base.apk build/unsigned.apk build/classes.dex

# --- Ключ для подписи ---
if [ -z "$KEYSTORE" ] && [ -f /root/apk/key.p12 ]; then
    KEYSTORE=/root/apk/key.p12
fi
if [ -z "$KEYSTORE" ]; then
    KEYSTORE="$WORK/localhost-debug.p12"
    if [ ! -f "$KEYSTORE" ]; then
        echo "==> ключ подписи не задан, создаю отладочный: $KEYSTORE"
        mkdir -p "$WORK"
        keytool -genkeypair -keystore "$KEYSTORE" -storetype PKCS12 -storepass "$STOREPASS" \
            -alias localhost -keyalg RSA -keysize 2048 -validity 10000 \
            -dname "CN=LocalHost Debug, O=LocalHost, C=RU" >/dev/null 2>&1
    fi
fi

echo "==> sign"
mkdir -p "$WORK/signer"
javac -nowarn -cp "$APKSIGJAR" -d "$WORK/signer" tools/Sign.java 2>/dev/null || true
java -cp "$APKSIGJAR:$WORK/signer" Sign build/unsigned.apk "$OUT" "$KEYSTORE" "$STOREPASS"

echo "==> готово: $OUT ($(wc -c < "$OUT") байт)"
