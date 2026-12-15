// Oma's Mahjong: the Android shell (a WebView around ../www). Same package and signing key as the APKs
// built before December 2026 without Gradle, so installed apps keep updating.
//
//   ./gradlew assembleRelease   APK  -> build/outputs/apk/release/OmasMahjong-release[-unsigned].apk
//   ./gradlew bundleRelease     AAB  -> build/outputs/bundle/release/OmasMahjong-release.aab
//   ./gradlew assembleDebug     test APK ("Oma's Mahjong test", nl.oma.mahjong.test) for trying a new shell
//
// The test app updates itself (src/debug/java/.../TestChannel.java): the "Test app" workflow
// (tools/test-app.yml) builds it on every branch push, signs it with the app key (so each new build installs
// over the previous one) and puts it on the GitHub release "test-app". It passes OMA_TEST_CODE (a number that
// only goes up) and OMA_TEST_FEED (where the release lives). Without them the test app does not look for updates.
//
// Signing comes from the environment, never from a file in git:
//   OMA_SIGN_STORE (path to the .jks), OMA_SIGN_ALIAS, OMA_SIGN_PASSWORD (store and key).
// The website APK uses the app key (alias "oma"); the Play bundle uses the Play upload key.
// Without OMA_SIGN_STORE the release build is unsigned (a build check only).
import javax.inject.Inject

plugins {
    id("com.android.application") version "9.5.3"
}

// the version lives in the manifest (release.py raises it at every release)
val manifestText = file("src/main/AndroidManifest.xml").readText()
val appVersionCode = Regex("""android:versionCode="(\d+)"""").find(manifestText)!!.groupValues[1].toInt()
val appVersionName = Regex("""android:versionName="([^"]*)"""").find(manifestText)!!.groupValues[1]

val signStore: String? = providers.environmentVariable("OMA_SIGN_STORE").orNull
val testCode: Int? = providers.environmentVariable("OMA_TEST_CODE").orNull?.trim()?.toIntOrNull()
val testFeed: String = (providers.environmentVariable("OMA_TEST_FEED").orNull ?: "").trim()

android {
    namespace = "nl.oma.mahjong"
    compileSdk = 36

    defaultConfig {
        applicationId = "nl.oma.mahjong"
        minSdk = 24
        targetSdk = 36
        versionCode = appVersionCode
        versionName = appVersionName
    }

    signingConfigs {
        create("oma") {
            if (signStore != null) {
                storeFile = file(signStore)
                storePassword = providers.environmentVariable("OMA_SIGN_PASSWORD").get()
                keyAlias = providers.environmentVariable("OMA_SIGN_ALIAS").get()
                keyPassword = providers.environmentVariable("OMA_SIGN_PASSWORD").get()
            }
        }
    }

    buildTypes {
        getByName("debug") {
            // the phone test build: its own app next to the real one, signed with the debug key
            applicationIdSuffix = ".test"
            versionNameSuffix = "-test"
        }
        getByName("release") {
            isMinifyEnabled = false      // a few small Java classes: nothing to shrink
            if (signStore != null) signingConfig = signingConfigs.getByName("oma")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_11
        targetCompatibility = JavaVersion.VERSION_11
    }

    lint {
        checkReleaseBuilds = false   // the release build never stops on a lint remark; run ./gradlew lint to see them
    }
}

// Play Billing (Familiepas) goes here when it is built, e.g.
//   dependencies { implementation("com.android.billingclient:billing:8.3.0") }
// Billing Library 8 or later is what Play requires.

// ../www (the game) -> assets/www in the app
abstract class CopyWww : DefaultTask() {
    @get:Inject
    abstract val fs: FileSystemOperations

    @get:InputDirectory
    @get:PathSensitive(PathSensitivity.RELATIVE)
    abstract val www: DirectoryProperty

    @get:OutputDirectory
    abstract val outputDir: DirectoryProperty

    @TaskAction
    fun copy() {
        fs.sync {
            from(www)
            into(outputDir.dir("www"))
        }
    }
}

val copyWww = tasks.register<CopyWww>("copyWww") {
    www.set(layout.projectDirectory.dir("../www"))
}

androidComponents {
    onVariants { variant ->
        variant.sources.assets?.addGeneratedSourceDirectory(copyWww, CopyWww::outputDir)
    }
}

// The self-updating test app (workflow "Test app", see the top): signed with the app key so every build
// installs over the last, a build number that only goes up, and where to look for the next build.
android.buildTypes.getByName("debug") {
    if (signStore != null) signingConfig = android.signingConfigs.getByName("oma")
    manifestPlaceholders["omaTestFeed"] = testFeed
}
androidComponents.onVariants(androidComponents.selector().withBuildType("debug")) { variant ->
    if (testCode != null) {
        variant.outputs.forEach { it.versionCode.set(testCode); it.versionName.set("$appVersionName-test.$testCode") }
    }
}
