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
import androidx.compose.material3.Button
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

data class Post(
    val id: Int,
    val username: String,
    val caption: String,
    val date: String,
    val likeCount: Int,
    val liked: Boolean
)

const val PAGE_SIZE = 6

@Composable
fun Community() {
    var posts by remember { mutableStateOf<List<Post>>(emptyList()) }
    var total by remember { mutableStateOf(0) }
    var page by remember { mutableStateOf(1) }
    var busy by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()

    suspend fun loadPage() {
        busy = true
        try {
            val res = Api.request("GET", "/api/posts?page=$page&limit=$PAGE_SIZE")
            val data = res.getJSONArray("data")
            val more = List(data.length()) { i ->
                val p = data.getJSONObject(i)
                Post(
                    p.getInt("id"),
                    p.getString("username"),
                    p.getString("caption"),
                    p.getString("createdAt").take(10),
                    p.getInt("likeCount"),
                    p.getBoolean("likedByMe")
                )
            }
            posts = posts + more
            total = res.getInt("total")
            page += 1
            message = if (total == 0) "No posts yet." else ""
        } catch (e: Exception) {
            message = "Cannot reach the server: " + e.message
        }
        busy = false
    }

    LaunchedEffect(Unit) { loadPage() }

    Column(modifier = Modifier.padding(top = 8.dp)) {
        if (message.isNotEmpty()) Text(message)
        LazyColumn {
            items(posts) { post ->
                PostCard(post, onLike = {
                    val on = !post.liked
                    val change = if (on) 1 else -1
                    posts = posts.map {
                        if (it.id == post.id) it.copy(liked = on, likeCount = it.likeCount + change) else it
                    }
                    scope.launch {
                        try {
                            Api.setFavorite("post", post.id, on)
                            message = ""
                        } catch (e: Exception) {
                            posts = posts.map {
                                if (it.id == post.id) it.copy(liked = !on, likeCount = it.likeCount - change) else it
                            }
                            message = e.message ?: "Something went wrong"
                        }
                    }
                })
            }
            item {
                if (posts.size < total) {
                    Button(
                        enabled = !busy,
                        modifier = Modifier.fillMaxWidth().padding(vertical = 12.dp),
                        onClick = { scope.launch { loadPage() } }
                    ) {
                        Text(if (busy) "Loading..." else "Load more")
                    }
                } else if (total > 0) {
                    Text("You have reached the end.", modifier = Modifier.padding(vertical = 12.dp))
                }
            }
        }
    }
}

@Composable
fun PostCard(post: Post, onLike: () -> Unit) {
    val bitmap by produceState<Bitmap?>(initialValue = null, post.id) {
        value = Api.loadBitmap("/api/posts/${post.id}/image")
    }

    Column(modifier = Modifier.fillMaxWidth().padding(top = 16.dp)) {
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text(post.username, style = MaterialTheme.typography.titleMedium)
            Text(post.date)
        }
        val img = bitmap
        if (img != null) {
            Image(
                bitmap = img.asImageBitmap(),
                contentDescription = post.caption,
                contentScale = ContentScale.FillWidth,
                modifier = Modifier.fillMaxWidth().padding(top = 8.dp)
            )
        } else {
            Text("Loading image...", modifier = Modifier.padding(top = 8.dp))
        }
        Text(post.caption, modifier = Modifier.padding(top = 8.dp))
        Row(verticalAlignment = Alignment.CenterVertically) {
            TextButton(onClick = onLike) {
                Text(if (post.liked) "\u2665" else "\u2661", style = MaterialTheme.typography.titleLarge)
            }
            Text(post.likeCount.toString())
        }
    }
}
