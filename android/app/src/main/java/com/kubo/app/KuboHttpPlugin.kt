package com.kubo.app

import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.net.HttpURLConnection
import java.net.URL

@CapacitorPlugin(name = "KuboHttp")
class KuboHttpPlugin : Plugin() {
    @PluginMethod
    fun request(call: PluginCall) {
        val url = call.getString("url")?.trim().orEmpty()
        if (url.isEmpty()) {
            call.reject("URL is required")
            return
        }
        val method = (call.getString("method") ?: "GET").uppercase()
        val body = call.getString("body")
        val timeoutMs = (call.getInt("timeoutMs") ?: 90_000).coerceIn(1_000, 180_000)
        val headers = call.getObject("headers")

        Thread {
            var connection: HttpURLConnection? = null
            try {
                val target = URL(url)
                if (target.protocol != "https") {
                    call.reject("HTTPS is required")
                    return@Thread
                }
                connection = (target.openConnection() as HttpURLConnection).apply {
                    requestMethod = method
                    connectTimeout = timeoutMs
                    readTimeout = timeoutMs
                    instanceFollowRedirects = true
                    useCaches = false
                }
                headers?.keys()?.forEach { key ->
                    val value = headers.getString(key)
                    if (value != null) connection.setRequestProperty(key, value)
                }
                if (body != null && method != "GET" && method != "HEAD") {
                    connection.doOutput = true
                    connection.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
                }

                val status = connection.responseCode
                val stream = if (status >= 400) connection.errorStream else connection.inputStream
                val text = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
                val responseHeaders = JSObject()
                connection.headerFields.forEach { (key, values) ->
                    if (!key.isNullOrBlank() && values.isNotEmpty()) {
                        responseHeaders.put(key, values.first())
                    }
                }
                call.resolve(
                    JSObject()
                        .put("status", status)
                        .put("body", text)
                        .put("headers", responseHeaders)
                )
            } catch (error: Exception) {
                call.reject(error.message ?: "request_failed")
            } finally {
                connection?.disconnect()
            }
        }.start()
    }
}
