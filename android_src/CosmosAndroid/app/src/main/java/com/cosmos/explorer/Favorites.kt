package com.cosmos.explorer

import android.graphics.Bitmap
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch

data class Fav(val type: String, val id: Int, val title: String, val imageUrl: String?)

@Composable
fun Favorites() {
    var items by remember { mutableStateOf<List<Fav>>(emptyList()) }
    var message by remember { mutableStateOf("Loading...") }
    var confirmClear by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    LaunchedEffect(Unit) {
        try {
            val res = Api.request("GET", "/api/favorites?page=1&limit=100")
            val data = res.getJSONArray("data")
            items = List(data.length()) { i ->
                val f = data.getJSONObject(i)
                Fav(
                    f.getString("type"),
                    f.getInt("id"),
                    f.getString("title"),
                    if (f.has("image_url")) f.getString("image_url") else null
                )
            }
            message = if (items.isEmpty()) "Nothing here yet. Tap the heart on a planet or a post." else ""
        } catch (e: Exception) {
            message = "Cannot reach the server: " + e.message
        }
    }

    if (confirmClear) {
        AlertDialog(
            onDismissRequest = { confirmClear = false },
            title = { Text("Clear all favorites?") },
            text = { Text("This removes every item you have saved.") },
            confirmButton = {
                TextButton(onClick = {
                    confirmClear = false
                    scope.launch {
                        try {
                            Api.request("DELETE", "/api/favorites")
                            items = emptyList()
                            message = "Nothing here yet. Tap the heart on a planet or a post."
                        } catch (e: Exception) {
                            message = e.message ?: "Something went wrong"
                        }
                    }
                }) { Text("Clear all") }
            },
            dismissButton = { TextButton(onClick = { confirmClear = false }) { Text("Cancel") } }
        )
    }

    Column(modifier = Modifier.padding(top = 8.dp)) {
        if (message.isNotEmpty()) Text(message)
        LazyColumn {
            items(items) { fav ->
                FavRow(fav, onRemove = {
                    scope.launch {
                        try {
                            Api.setFavorite(fav.type, fav.id, false)
                            items = items.filterNot { it.type == fav.type && it.id == fav.id }
                            if (items.isEmpty()) message = "Nothing here yet. Tap the heart on a planet or a post."
                        } catch (e: Exception) {
                            message = e.message ?: "Something went wrong"
                        }
                    }
                })
            }
            item {
                if (items.isNotEmpty()) {
                    TextButton(onClick = { confirmClear = true }) { Text("Clear all") }
                }
            }
        }
    }
}

@Composable
fun FavRow(fav: Fav, onRemove: () -> Unit) {
    val bitmap by produceState<Bitmap?>(initialValue = null, fav.imageUrl) {
        value = fav.imageUrl?.let { Api.loadBitmap(it) }
    }

    Column(modifier = Modifier.fillMaxWidth().padding(top = 12.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(fav.type.uppercase(), style = MaterialTheme.typography.labelSmall)
                Text(fav.title, style = MaterialTheme.typography.titleMedium)
            }
            TextButton(onClick = onRemove) { Text("\u2665", style = MaterialTheme.typography.titleLarge) }
        }
        val img = bitmap
        if (img != null) {
            Image(
                bitmap = img.asImageBitmap(),
                contentDescription = fav.title,
                contentScale = ContentScale.FillWidth,
                modifier = Modifier.fillMaxWidth()
            )
        }
    }
}
