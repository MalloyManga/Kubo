package com.studylens.app

import android.Manifest
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.ActivityCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging

@CapacitorPlugin(
    name = "AgentNotifications",
    permissions = [Permission(alias = "notifications", strings = [Manifest.permission.POST_NOTIFICATIONS])]
)
class AgentNotificationsPlugin : Plugin() {
    companion object {
        private const val CHANNEL_ID = "studylens.updates"
        private const val NOTIFICATIONS_ALIAS = "notifications"
    }

    @PluginMethod
    fun requestPermission(call: PluginCall) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
            ActivityCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
        ) {
            resolvePermission(call)
            return
        }

        requestPermissionForAlias(NOTIFICATIONS_ALIAS, call, "notificationsPermissionResult")
    }

    @PermissionCallback
    private fun notificationsPermissionResult(call: PluginCall) {
        resolvePermission(call)
    }

    @PluginMethod
    fun areEnabled(call: PluginCall) {
        call.resolve(JSObject().put("enabled", NotificationManagerCompat.from(context).areNotificationsEnabled()))
    }

    @PluginMethod
    fun show(call: PluginCall) {
        val title = call.getString("title")?.trim().orEmpty()
        if (title.isEmpty()) {
            call.reject("A notification title is required")
            return
        }

        val body = call.getString("body").orEmpty()
        val notificationManager = NotificationManagerCompat.from(context)
        if (!notificationManager.areNotificationsEnabled()) {
            call.reject("Notifications are disabled")
            return
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ActivityCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            call.reject("Notification permission denied")
            return
        }

        try {
            ensureChannel()
            val notificationId = title.hashCode()
            val contentIntent = PendingIntent.getActivity(
                context,
                notificationId,
                Intent(context, MainActivity::class.java).apply {
                    flags = Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
                },
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val notification = NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_notifications)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(NotificationCompat.BigTextStyle().bigText(body))
                .setContentIntent(contentIntent)
                .setAutoCancel(true)
                .build()

            notificationManager.notify(notificationId, notification)
            call.resolve()
        } catch (error: SecurityException) {
            call.reject("Notification permission denied", error)
        } catch (error: Exception) {
            call.reject("Unable to show notification", error)
        }
    }

    private fun resolvePermission(call: PluginCall) {
        val state = if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            PermissionState.GRANTED
        } else {
            getPermissionState(NOTIFICATIONS_ALIAS)
                ?: if (ActivityCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) {
                    PermissionState.GRANTED
                } else {
                    PermissionState.PROMPT
                }
        }
        call.resolve(JSObject().put("notification", state.toString()))
    }

    @PluginMethod
    fun getToken(call: PluginCall) {
        if (!hasGooglePlayServices()) {
            resolveFcmToken(call, false, null)
            return
        }
        if (FirebaseApp.getApps(context).isEmpty()) {
            resolveFcmToken(call, false, null)
            return
        }

        call.setKeepAlive(true)
        try {
            FirebaseMessaging.getInstance().token.addOnCompleteListener { task ->
                val token = if (task.isSuccessful) task.result?.trim()?.takeIf { it.isNotEmpty() } else null
                if (token != null) StudyLensMessagingService.persistToken(context, token)
                resolveFcmToken(call, true, token ?: StudyLensMessagingService.getCachedToken(context))
            }
        } catch (_: Exception) {
            resolveFcmToken(call, true, StudyLensMessagingService.getCachedToken(context))
        }
    }

    private fun hasGooglePlayServices(): Boolean {
        return try {
            context.packageManager.getPackageInfo("com.google.android.gms", 0)
            true
        } catch (_: PackageManager.NameNotFoundException) {
            false
        }
    }

    private fun resolveFcmToken(call: PluginCall, supported: Boolean, token: String?) {
        call.resolve(JSObject().put("supported", supported).put("token", token))
    }

    private fun ensureChannel(context: Context = getContext()) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = android.app.NotificationChannel(
                CHANNEL_ID,
                context.getString(R.string.notification_channel_name),
                android.app.NotificationManager.IMPORTANCE_DEFAULT
            ).apply {
                description = context.getString(R.string.notification_channel_description)
            }
            val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as android.app.NotificationManager
            manager.createNotificationChannel(channel)
        }
    }
}
