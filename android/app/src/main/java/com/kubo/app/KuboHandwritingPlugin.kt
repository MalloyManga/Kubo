package com.kubo.app

import android.app.Activity
import android.content.Intent
import androidx.activity.result.ActivityResult
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.File
import java.util.UUID

@CapacitorPlugin(name = "KuboHandwriting")
class KuboHandwritingPlugin : Plugin() {
    private var inputFile: File? = null
    private var outputFile: File? = null

    @PluginMethod
    fun open(call: PluginCall) {
        val payload = call.getString("payload")
        if (payload.isNullOrBlank()) {
            call.reject("payload_required")
            return
        }
        try {
            val id = UUID.randomUUID().toString()
            val input = File(context.cacheDir, "kubo-handwriting-in-$id.json")
            input.writeText(payload)
            val output = File(context.cacheDir, "kubo-handwriting-out-$id.json")
            inputFile = input
            outputFile = output
            val intent = Intent(context, HandwritingActivity::class.java)
                .putExtra(HandwritingActivity.EXTRA_INPUT_PATH, input.absolutePath)
                .putExtra(HandwritingActivity.EXTRA_OUTPUT_PATH, output.absolutePath)
            // Capacitor persists the last plugin call when an Activity starts.
            // Keep the large handwriting payload out of that saved state.
            call.getData().remove("payload")
            startActivityForResult(call, intent, "handleEditorResult")
        } catch (error: Exception) {
            cleanup()
            call.reject(error.message ?: "editor_unavailable")
        }
    }

    @ActivityCallback
    private fun handleEditorResult(call: PluginCall, result: ActivityResult) {
        try {
            if (result.resultCode != Activity.RESULT_OK) {
                call.resolve(JSObject().put("status", "cancelled"))
                return
            }
            val output = outputFile
            val text = if (output != null && output.exists()) output.readText() else ""
            if (text.isBlank()) {
                call.reject("empty_result")
                return
            }
            call.resolve(JSObject().put("status", "saved").put("result", text))
        } catch (error: Exception) {
            call.reject(error.message ?: "result_unavailable")
        } finally {
            cleanup()
        }
    }

    private fun cleanup() {
        inputFile?.delete()
        outputFile?.delete()
        inputFile = null
        outputFile = null
    }
}
