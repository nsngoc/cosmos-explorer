package com.cosmos.explorer

import android.content.Context
import android.content.SharedPreferences
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Build
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

class ApiException(message: String) : Exception(message)

object Api {
    private fun isEmulator(): Boolean =
        Build.FINGERPRINT.contains("generic") ||
                Build.FINGERPRINT.contains("emulator") ||
                Build.FINGERPRINT.contains("sdk_gphone") ||
                Build.HARDWARE.contains("ranchu") ||
                Build.HARDWARE.contains("goldfish")

    val BASE_URL: String =
        if (isEmulator()) "http://10.0.2.2:3000" else "http://127.0.0.1:3000"

    private lateinit var prefs: SharedPreferences

    var token: String? = null
        private set
    var username: String? = null
        private set

    fun init(context: Context) {
        prefs = context.getSharedPreferences("cosmos", Context.MODE_PRIVATE)
        token = prefs.getString("token", null)
        username = prefs.getString("username", null)
    }

    private fun save(newToken: String?, newName: String?) {
        token = newToken
        username = newName
        prefs.edit().putString("token", newToken).putString("username", newName).apply()
    }

    suspend fun request(method: String, path: String, body: JSONObject? = null): JSONObject =
        withContext(Dispatchers.IO) {
            val conn = URL(BASE_URL + path).openConnection() as HttpURLConnection
            conn.requestMethod = method
            conn.connectTimeout = 5000
            conn.readTimeout = 8000
            token?.let { conn.setRequestProperty("Authorization", "Bearer $it") }
            if (body != null) {
                conn.doOutput = true
                conn.setRequestProperty("Content-Type", "application/json")
                conn.outputStream.use { it.write(body.toString().toByteArray()) }
            }
            try {
                val code = conn.responseCode
                val stream = if (code >= 400) conn.errorStream else conn.inputStream
                val text = stream?.bufferedReader()?.readText().orEmpty()
                val json = if (text.isBlank()) JSONObject() else JSONObject(text)
                if (code >= 400) {
                    if (code == 401 && token != null) save(null, null)
                    throw ApiException(json.optString("error", "Something went wrong (HTTP $code)"))
                }
                json
            } finally {
                conn.disconnect()
            }
        }

    private suspend fun authenticate(path: String, name: String, password: String) {
        val body = JSONObject().put("username", name).put("password", password)
        val res = request("POST", path, body)
        save(res.getString("token"), res.getJSONObject("user").getString("username"))
    }

    suspend fun login(name: String, password: String) = authenticate("/api/auth/login", name, password)

    suspend fun register(name: String, password: String) = authenticate("/api/auth/register", name, password)

    suspend fun favoriteIds(type: String): Set<Int> {
        val ids = mutableSetOf<Int>()
        var page = 1
        while (page < 50) {
            val res = request("GET", "/api/favorites?page=$page&limit=100")
            val data = res.getJSONArray("data")
            for (i in 0 until data.length()) {
                val f = data.getJSONObject(i)
                if (f.getString("type") == type) ids.add(f.getInt("id"))
            }
            if (page * 100 >= res.getInt("total")) break
            page++
        }
        return ids
    }

    suspend fun setFavorite(type: String, id: Int, on: Boolean) {
        try {
            if (on) {
                request("POST", "/api/favorites", JSONObject().put("type", type).put("id", id))
            } else {
                request("DELETE", "/api/favorites/$type/$id")
            }
        } catch (e: ApiException) {
            val m = e.message.orEmpty()
            if (!m.contains("Already in favorites") && !m.contains("Not in favorites")) throw e
        }
    }

    suspend fun loadBitmap(path: String): Bitmap? = withContext(Dispatchers.IO) {
        val full = if (path.startsWith("http")) path else BASE_URL + path
        val conn = URL(full).openConnection() as HttpURLConnection
        conn.connectTimeout = 5000
        conn.readTimeout = 15000
        try {
            if (conn.responseCode >= 400) return@withContext null
            val bytes = conn.inputStream.readBytes()
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
            var sample = 1
            while (bounds.outWidth / sample > 1000) sample *= 2
            val opts = BitmapFactory.Options().apply { inSampleSize = sample }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, opts)
        } catch (e: Exception) {
            null
        } finally {
            conn.disconnect()
        }
    }

    suspend fun thumbnailFor(detailUrl: String, title: String): String? {
        return try {
            val detail = request("GET", detailUrl)
            for (key in listOf("thumbnail", "image_url", "image")) {
                val v = detail.optString(key, "")
                if (v.startsWith("/") || v.startsWith("http")) return v
            }
            val query = detail.optString("image_query", "").ifEmpty { title }
            val res = request("GET", "/api/nasa/images?limit=8&q=" + java.net.URLEncoder.encode(query, "UTF-8"))
            val data = res.getJSONArray("data")
            for (i in 0 until data.length()) {
                val url = data.getJSONObject(i).optString("thumbnail_url", "")
                if (url.isNotEmpty()) return url
            }
            null
        } catch (e: Exception) {
            null
        }
    }

    suspend fun logout() {
        try {
            request("POST", "/api/auth/logout")
        } catch (_: Exception) {
        }
        save(null, null)
    }
}
