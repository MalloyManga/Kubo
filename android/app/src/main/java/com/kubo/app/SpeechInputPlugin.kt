package com.kubo.app

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import androidx.core.app.ActivityCompat
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import kotlin.math.max
import kotlin.math.min

@CapacitorPlugin(
    name = "SpeechInput",
    permissions = [Permission(alias = "microphone", strings = [Manifest.permission.RECORD_AUDIO])]
)
class SpeechInputPlugin : Plugin() {
    companion object {
        private const val MICROPHONE_ALIAS = "microphone"
    }

    private var recognizer: SpeechRecognizer? = null
    private var activeLang: String = "zh-CN"

    @PluginMethod
    fun isAvailable(call: PluginCall) {
        val onDeviceAvailable = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            SpeechRecognizer.isOnDeviceRecognitionAvailable(context)
        } else {
            false
        }
        val systemAvailable = SpeechRecognizer.isRecognitionAvailable(context)
        val usable = !usesStubRecognizer() && (onDeviceAvailable || systemAvailable)
        call.resolve(
            JSObject()
                .put("available", usable)
                .put("onDeviceAvailable", onDeviceAvailable)
        )
    }

    @PluginMethod
    fun requestPermission(call: PluginCall) {
        if (hasRecordAudioPermission()) {
            call.resolve(JSObject().put("granted", true))
            return
        }
        requestPermissionForAlias(MICROPHONE_ALIAS, call, "microphonePermissionResult")
    }

    @PermissionCallback
    private fun microphonePermissionResult(call: PluginCall) {
        val granted = getPermissionState(MICROPHONE_ALIAS) == PermissionState.GRANTED || hasRecordAudioPermission()
        call.resolve(JSObject().put("granted", granted))
    }

    @PluginMethod
    fun start(call: PluginCall) {
        if (!hasRecordAudioPermission()) {
            call.reject("Microphone permission denied")
            return
        }
        if (usesStubRecognizer()) {
            call.reject("Built-in speech recognition is unavailable on this device")
            return
        }

        val lang = call.getString("lang")?.trim().orEmpty().ifEmpty { "zh-CN" }
        activeLang = lang

        bridge.activity.runOnUiThread {
            try {
                destroyRecognizerOnMainThread()

                val onDeviceAvailable = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    SpeechRecognizer.isOnDeviceRecognitionAvailable(context)
                } else {
                    false
                }
                val systemAvailable = SpeechRecognizer.isRecognitionAvailable(context)

                val instance = when {
                    onDeviceAvailable && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU ->
                        SpeechRecognizer.createOnDeviceSpeechRecognizer(context)
                    systemAvailable ->
                        SpeechRecognizer.createSpeechRecognizer(context)
                    else -> null
                }

                if (instance == null) {
                    call.reject("Built-in speech recognition is unavailable on this device")
                    return@runOnUiThread
                }

                instance.setRecognitionListener(createListener())
                recognizer = instance

                val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE, activeLang)
                    putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                    putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
                    putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
                }

                instance.startListening(intent)
                call.resolve(JSObject().put("started", true).put("onDevice", onDeviceAvailable))
            } catch (error: Exception) {
                destroyRecognizerOnMainThread()
                call.reject("Unable to start built-in speech recognition", error)
            }
        }
    }

    @PluginMethod
    fun stop(call: PluginCall) {
        bridge.activity.runOnUiThread {
            try {
                recognizer?.stopListening()
            } catch (_: Exception) {
            }
            call.resolve()
        }
    }

    @PluginMethod
    fun cancel(call: PluginCall) {
        bridge.activity.runOnUiThread {
            destroyRecognizerOnMainThread()
            notifyListeners("speechState", JSObject().put("state", "canceled"))
            call.resolve()
        }
    }

    override fun handleOnDestroy() {
        bridge?.activity?.runOnUiThread {
            destroyRecognizerOnMainThread()
        }
        super.handleOnDestroy()
    }

    private fun hasRecordAudioPermission(): Boolean {
        return ActivityCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) ==
            PackageManager.PERMISSION_GRANTED
    }

    private fun usesStubRecognizer(): Boolean {
        val service = Settings.Secure.getString(
            context.contentResolver,
            "voice_recognition_service"
        ).orEmpty()
        return service.contains("FakeRecognitionService", ignoreCase = true) ||
            service.startsWith("com.google.android.tts/", ignoreCase = true)
    }

    private fun destroyRecognizerOnMainThread() {
        try {
            recognizer?.cancel()
            recognizer?.destroy()
        } catch (_: Exception) {
        } finally {
            recognizer = null
        }
    }

    private fun createListener(): RecognitionListener {
        return object : RecognitionListener {
            override fun onReadyForSpeech(params: Bundle?) {
                notifyListeners("speechState", JSObject().put("state", "ready"))
            }

            override fun onBeginningOfSpeech() {
                notifyListeners("speechState", JSObject().put("state", "speaking"))
            }

            override fun onRmsChanged(rmsdB: Float) {
                val normalized = min(1f, max(0f, (rmsdB + 2f) / 12f))
                notifyListeners("speechRms", JSObject().put("level", normalized.toDouble()))
            }

            override fun onBufferReceived(buffer: ByteArray?) {}

            override fun onEndOfSpeech() {
                notifyListeners("speechState", JSObject().put("state", "processing"))
            }

            override fun onError(error: Int) {
                val message = when (error) {
                    SpeechRecognizer.ERROR_AUDIO -> "audio"
                    SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "permission"
                    SpeechRecognizer.ERROR_NO_MATCH,
                    SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "no-match"
                    SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> "busy"
                    else -> "unavailable"
                }
                destroyRecognizerOnMainThread()
                notifyListeners("speechError", JSObject().put("code", message))
            }

            override fun onResults(results: Bundle?) {
                val text = results
                    ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                    ?.firstOrNull()
                    ?.trim()
                    .orEmpty()
                destroyRecognizerOnMainThread()
                notifyListeners("speechResult", JSObject().put("text", text))
                notifyListeners("speechState", JSObject().put("state", "ended"))
            }

            override fun onPartialResults(partialResults: Bundle?) {
                val text = partialResults
                    ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                    ?.firstOrNull()
                    ?.trim()
                    .orEmpty()
                if (text.isNotEmpty()) {
                    notifyListeners("speechPartial", JSObject().put("text", text))
                }
            }

            override fun onEvent(eventType: Int, params: Bundle?) {}
        }
    }
}
