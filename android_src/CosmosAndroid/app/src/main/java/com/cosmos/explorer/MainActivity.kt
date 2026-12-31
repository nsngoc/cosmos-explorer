package com.cosmos.explorer

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.cosmos.explorer.ui.theme.CosmosAndroidTheme
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

const val BASE_URL = "http://10.0.2.2:3000"

suspend fun getJson(path: String): JSONObject = withContext(Dispatchers.IO) {
    val conn = URL(BASE_URL + path).openConnection() as HttpURLConnection
    conn.connectTimeout = 5000
    conn.readTimeout = 8000
    try {
        JSONObject(conn.inputStream.bufferedReader().readText())
    } finally {
        conn.disconnect()
    }
}

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            CosmosAndroidTheme {
                PlanetList()
            }
        }
    }
}

@Composable
fun PlanetList() {
    var lines by remember { mutableStateOf(listOf("Loading...")) }

    LaunchedEffect(Unit) {
        lines = try {
            val data = getJson("/api/planets?limit=20").getJSONArray("data")
            List(data.length()) { i ->
                val p = data.getJSONObject(i)
                p.getString("name") + " - " + p.getString("type")
            }
        } catch (e: Exception) {
            listOf("Cannot reach the server: " + e.message)
        }
    }

    Column(modifier = Modifier.fillMaxSize().padding(24.dp)) {
        Text("Cosmos Explorer", style = MaterialTheme.typography.headlineMedium)
        lines.forEach { Text(it, modifier = Modifier.padding(top = 8.dp)) }
    }
}
