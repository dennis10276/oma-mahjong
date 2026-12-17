// Omajong Android shell: one Gradle module (this folder). The game itself is ../www, copied in as
// assets/www at build time. Build with ./gradlew assembleRelease (APK) or ./gradlew bundleRelease (AAB).
//
// Maven Central comes first from Google's mirror of it (maven-central.storage-download.googleapis.com): on GitHub's
// shared runners repo.maven.apache.org often answers "429 Too Many Requests" (Dec 2026: half the failed Android runs),
// and Gradle then gives up on the whole build. The mirror holds the same files; anything it lacks falls through to
// Maven Central itself.
// (written out twice: the pluginManagement block cannot see values declared in this file)
pluginManagement {
    repositories {
        google()
        maven("https://maven-central.storage-download.googleapis.com/maven2/")
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()        // Play Billing Library (com.android.billingclient:billing) comes from here
        maven("https://maven-central.storage-download.googleapis.com/maven2/")
        mavenCentral()
    }
}
rootProject.name = "OmasMahjong"
