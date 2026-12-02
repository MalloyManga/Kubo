package com.kubo.app

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.util.UUID
import kotlin.math.max
import kotlin.math.roundToInt

data class HwPoint(
    var x: Float,
    var y: Float,
    var pressure: Float,
    var time: Long
)

data class HwStroke(
    val id: String,
    val tool: String,
    val color: Int,
    val size: Float,
    val points: MutableList<HwPoint>
)

data class HwCrop(
    val x: Float,
    val y: Float,
    val width: Float,
    val height: Float
)

data class HwImageLayer(
    val id: String,
    val dataUrl: String,
    val naturalWidth: Int,
    val naturalHeight: Int,
    var x: Float,
    var y: Float,
    var width: Float,
    var height: Float,
    val crop: HwCrop?,
    val bitmap: Bitmap
)

data class HwDocument(
    var canvasWidth: Float,
    var canvasHeight: Float,
    val strokes: MutableList<HwStroke>,
    val imageLayers: MutableList<HwImageLayer>,
    val excerptsJson: String
)

object HandwritingCodec {
    private val TOOLS = setOf("ballpoint", "fountain", "pencil")

    fun parse(data: JSONObject): HwDocument {
        val width = data.optDouble("canvasWidth", 1200.0).toFloat().coerceIn(320f, 4096f)
        val height = data.optDouble("canvasHeight", 840.0).toFloat().coerceIn(240f, 4096f)
        val strokes = mutableListOf<HwStroke>()
        val strokeArray = data.optJSONArray("strokes") ?: JSONArray()
        for (index in 0 until strokeArray.length()) {
            val item = strokeArray.optJSONObject(index) ?: continue
            val tool = item.optString("tool", "ballpoint").let { if (it in TOOLS) it else "ballpoint" }
            val points = mutableListOf<HwPoint>()
            val pointArray = item.optJSONArray("points") ?: JSONArray()
            for (pointIndex in 0 until pointArray.length()) {
                val point = pointArray.optJSONObject(pointIndex) ?: continue
                points.add(
                    HwPoint(
                        x = point.optDouble("x", 0.0).toFloat(),
                        y = point.optDouble("y", 0.0).toFloat(),
                        pressure = point.optDouble("p", 1.0).toFloat().coerceIn(0.05f, 2f),
                        time = point.optLong("t", 0L)
                    )
                )
            }
            if (points.isEmpty()) continue
            strokes.add(
                HwStroke(
                    id = item.optString("id").ifBlank { UUID.randomUUID().toString() },
                    tool = tool,
                    color = parseColor(item.optString("color"), Color.BLACK),
                    size = item.optDouble("size", 5.5).toFloat().coerceIn(1f, 40f),
                    points = points
                )
            )
        }

        val images = mutableListOf<HwImageLayer>()
        val imageArray = data.optJSONArray("imageLayers") ?: JSONArray()
        for (index in 0 until imageArray.length()) {
            val item = imageArray.optJSONObject(index) ?: continue
            val dataUrl = item.optString("dataUrl")
            val bitmap = decodeDataUrl(dataUrl) ?: continue
            val naturalWidth = item.optInt("naturalWidth", bitmap.width).coerceAtLeast(1)
            val naturalHeight = item.optInt("naturalHeight", bitmap.height).coerceAtLeast(1)
            val cropObject = item.optJSONObject("crop")
            val crop = if (cropObject != null && cropObject.has("width") && cropObject.has("height")) {
                HwCrop(
                    x = cropObject.optDouble("x", 0.0).toFloat(),
                    y = cropObject.optDouble("y", 0.0).toFloat(),
                    width = cropObject.optDouble("width", 1.0).toFloat(),
                    height = cropObject.optDouble("height", 1.0).toFloat()
                )
            } else null
            images.add(
                HwImageLayer(
                    id = item.optString("id").ifBlank { UUID.randomUUID().toString() },
                    dataUrl = dataUrl,
                    naturalWidth = naturalWidth,
                    naturalHeight = naturalHeight,
                    x = item.optDouble("x", 0.0).toFloat(),
                    y = item.optDouble("y", 0.0).toFloat(),
                    width = item.optDouble("width", naturalWidth.toDouble()).toFloat().coerceAtLeast(1f),
                    height = item.optDouble("height", naturalHeight.toDouble()).toFloat().coerceAtLeast(1f),
                    crop = crop,
                    bitmap = bitmap
                )
            )
        }

        return HwDocument(
            canvasWidth = width,
            canvasHeight = height,
            strokes = strokes,
            imageLayers = images,
            excerptsJson = data.optJSONArray("excerpts")?.toString() ?: "[]"
        )
    }

    fun toJson(document: HwDocument): JSONObject {
        val data = JSONObject()
        data.put("canvasWidth", document.canvasWidth.roundToInt())
        data.put("canvasHeight", document.canvasHeight.roundToInt())

        val strokes = JSONArray()
        for (stroke in document.strokes) {
            val item = JSONObject()
            item.put("id", stroke.id)
            item.put("tool", stroke.tool)
            item.put("color", colorToHex(stroke.color))
            item.put("size", stroke.size.toDouble())
            val points = JSONArray()
            for (point in stroke.points) {
                points.put(
                    JSONObject()
                        .put("x", point.x.toDouble())
                        .put("y", point.y.toDouble())
                        .put("p", point.pressure.toDouble())
                        .put("t", point.time)
                )
            }
            item.put("points", points)
            strokes.put(item)
        }
        data.put("strokes", strokes)

        val images = JSONArray()
        for (layer in document.imageLayers) {
            val item = JSONObject()
            item.put("id", layer.id)
            item.put("dataUrl", layer.dataUrl)
            item.put("naturalWidth", layer.naturalWidth)
            item.put("naturalHeight", layer.naturalHeight)
            item.put("x", layer.x.toDouble())
            item.put("y", layer.y.toDouble())
            item.put("width", layer.width.toDouble())
            item.put("height", layer.height.toDouble())
            layer.crop?.let { crop ->
                item.put(
                    "crop",
                    JSONObject()
                        .put("x", crop.x.toDouble())
                        .put("y", crop.y.toDouble())
                        .put("width", crop.width.toDouble())
                        .put("height", crop.height.toDouble())
                )
            }
            images.put(item)
        }
        data.put("imageLayers", images)
        data.put("excerpts", JSONArray(document.excerptsJson))
        return data
    }

    fun decodeDataUrl(dataUrl: String): Bitmap? {
        val comma = dataUrl.indexOf(',')
        if (comma < 0 || comma == dataUrl.lastIndex) return null
        return try {
            val bytes = Base64.decode(dataUrl.substring(comma + 1), Base64.DEFAULT)
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
        } catch (_: Exception) {
            null
        }
    }

    fun encodeBitmap(bitmap: Bitmap, maxDimension: Int = 1600): Pair<String, Bitmap> {
        val scale = minOf(1f, maxDimension.toFloat() / max(bitmap.width, bitmap.height))
        val scaled = if (scale < 1f) {
            Bitmap.createScaledBitmap(
                bitmap,
                max(1, (bitmap.width * scale).roundToInt()),
                max(1, (bitmap.height * scale).roundToInt()),
                true
            )
        } else bitmap
        val output = ByteArrayOutputStream()
        scaled.compress(Bitmap.CompressFormat.JPEG, 88, output)
        val encoded = Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP)
        return "data:image/jpeg;base64,$encoded" to scaled
    }

    fun parseColor(value: String?, fallback: Int): Int {
        if (value.isNullOrBlank()) return fallback
        return try {
            Color.parseColor(value)
        } catch (_: Exception) {
            fallback
        }
    }

    fun colorToHex(color: Int): String = String.format("#%06X", 0xFFFFFF and color)
}
