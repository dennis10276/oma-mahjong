// Oma's Mahjong Android shell: one Gradle module (this folder). The game itself is ../www, copied in as
// assets/www at build time. Build with ./gradlew assembleRelease (APK) or ./gradlew bundleRelease (AAB).
pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()        // Play Billing Library (com.android.billingclient:billing) comes from here
        mavenCentral()
    }
}
rootProject.name = "OmasMahjong"
