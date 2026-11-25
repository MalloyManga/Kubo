package com.studylens.app

import android.content.Context
import com.google.firebase.messaging.FirebaseMessagingService

class StudyLensMessagingService : FirebaseMessagingService() {
    override fun onNewToken(token: String) {
        super.onNewToken(token)
        persistToken(this, token)
    }

    companion object {
        private const val PREFS_NAME = "studylens_notifications"
        private const val FCM_TOKEN_KEY = "fcm_token"

        fun persistToken(context: Context, token: String) {
            context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .putString(FCM_TOKEN_KEY, token)
                .apply()
        }

        fun getCachedToken(context: Context): String? {
            return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .getString(FCM_TOKEN_KEY, null)
                ?.trim()
                ?.takeIf { it.isNotEmpty() }
        }
    }
}
