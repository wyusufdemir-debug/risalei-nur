// Nur Takip · Android (Trusted Web Activity)
// Uygulama, yayındaki web uygulamasını (GitHub Pages) Chrome'un tam ekran kipinde açar.
// Sürüm yükseltirken versionCode'u her seferinde 1 artır (Play aynı numarayı ikinci kez kabul etmez).
plugins {
    id("com.android.application")
}

android {
    namespace = "tr.nurtakip.app"
    compileSdk = 36

    defaultConfig {
        applicationId = "tr.nurtakip.app"
        minSdk = 24
        targetSdk = 36
        versionCode = 1
        versionName = "1.0.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation("com.google.androidbrowserhelper:androidbrowserhelper:2.7.2")
}
