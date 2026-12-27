import java.util.Properties

plugins {
    id("com.android.application")
}

// Release signing keys live in keystore.properties (never commit it or the .jks file).
val keystoreProps = Properties().apply {
    val f = rootProject.file("keystore.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}

android {
    namespace = "com.focusup.app"
    compileSdk = 36

    buildFeatures { buildConfig = true }

    defaultConfig {
        applicationId = "com.focusup.app"
        minSdk = 26
        targetSdk = 36
        versionCode = (project.property("proofVersionCode") as String).toInt()
        versionName = project.property("proofVersionName") as String
        // Google sign-in for Drive sync: only on when the owner has set up the Android OAuth client.
        // Turn it on with googleDrive=true in keystore.properties (local only) or GOALSTACK_GOOGLE_DRIVE=true.
        val googleDrive = (keystoreProps.getProperty("googleDrive") ?: System.getenv("GOALSTACK_GOOGLE_DRIVE") ?: "false").toBoolean()
        buildConfigField("boolean", "GOOGLE_DRIVE", googleDrive.toString())
    }

    signingConfigs {
        create("release") {
            if (keystoreProps.isNotEmpty()) {
                storeFile = rootProject.file(keystoreProps.getProperty("storeFile"))
                storePassword = keystoreProps.getProperty("storePassword")
                keyAlias = keystoreProps.getProperty("keyAlias")
                keyPassword = keystoreProps.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            if (keystoreProps.isNotEmpty()) signingConfig = signingConfigs.getByName("release")
        }
        // Google Play build: the same app without the Accessibility reel counter (src/play/AndroidManifest.xml
        // removes it), so it uses "simple mode" and locks whole apps. Build with: gradlew bundlePlay
        create("play") {
            initWith(getByName("release"))
            matchingFallbacks += listOf("release")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    // Built-in sounds are played straight from the APK, so they must stay uncompressed.
    androidResources {
        noCompress += listOf("wav")
    }

    sourceSets["main"].assets.srcDirs(layout.buildDirectory.dir("generated/webapp"))
}

// The app's screens come from ../focusup-app (the same files as the web version).
val copyWebApp by tasks.registering(Copy::class) {
    from(rootProject.file("../focusup-app")) {
        include("index.html", "styles.css", "theme.css", "app.js", "theme.js", "icons.js", "plan.js", "sync.js", "noise.js", "i18n.js", "art.js", "wall.js", "icon.svg", "vendor/**", "models/**", "sounds/**", "fonts/**")
    }
    into(layout.buildDirectory.dir("generated/webapp/www"))
}
tasks.named("preBuild") { dependsOn(copyWebApp) }

dependencies {
    // Google sign-in for the optional Drive sync (only the drive.appdata scope: a hidden app folder).
    implementation("com.google.android.gms:play-services-auth:21.3.0")
}
