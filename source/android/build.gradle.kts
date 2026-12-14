// Oma's Mahjong: the Android shell (a WebView around ../www). Same package and signing key as the APKs
// built before December 2026 without Gradle, so installed apps keep updating.
//
//   ./gradlew assembleRelease   APK  -> build/outputs/apk/release/OmasMahjong-release[-unsigned].apk
//   ./gradlew bundleRelease     AAB  -> build/outputs/bundle/release/OmasMahjong-release.aab
//   ./gradlew assembleDebug     test APK ("Oma's Mahjong test", nl.oma.mahjong.test) for trying a new shell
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

// Play Billing for the Familiepas (PassBilling.java). Play requires Billing Library 8 or later.
// Google login (GoogleLogin.java): Credential Manager plus Google's ID token option (newest stable, December 2026).
dependencies {
    implementation("com.android.billingclient:billing:8.3.0")
    implementation("androidx.credentials:credentials:1.6.0")
    implementation("androidx.credentials:credentials-play-services-auth:1.6.0")
    implementation("com.google.android.libraries.identity.googleid:googleid:1.2.1")
}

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
