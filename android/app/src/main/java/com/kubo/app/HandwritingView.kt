package com.kubo.app

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.DashPathEffect
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PorterDuff
import android.graphics.Rect
import android.graphics.RectF
import android.os.Build
import android.view.MotionEvent
import android.view.View
import java.util.UUID
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min

class HandwritingView(context: Context, val document: HwDocument) : View(context) {
    private data class Snapshot(
        val strokes: List<HwStroke>,
        val images: List<HwImageLayer>
    )

    private val paperPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE }
    private val gridPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.argb(28, 24, 24, 27) }
    private val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
        strokeJoin = Paint.Join.ROUND
    }
    private val dotPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.BLACK }
    private val selectionPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        color = Color.rgb(2, 163, 254)
        strokeWidth = 2.5f
        pathEffect = DashPathEffect(floatArrayOf(10f, 7f), 0f)
    }
    private val handlePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.rgb(2, 163, 254) }
    private val eraserCursorPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        color = Color.rgb(2, 163, 254)
        strokeWidth = 2.2f
    }

    private val paperBitmap: Bitmap = Bitmap.createBitmap(
        document.canvasWidth.toInt().coerceAtLeast(1),
        document.canvasHeight.toInt().coerceAtLeast(1),
        Bitmap.Config.ARGB_8888
    )
    private val contentBitmap = Bitmap.createBitmap(paperBitmap.width, paperBitmap.height, Bitmap.Config.ARGB_8888)
    private val liveBitmap = Bitmap.createBitmap(paperBitmap.width, paperBitmap.height, Bitmap.Config.ARGB_8888)
    private val contentCanvas = Canvas(contentBitmap)
    private val liveCanvas = Canvas(liveBitmap)
    private val paperCanvas = Canvas(paperBitmap)

    private val undoStack = ArrayDeque<Snapshot>()
    private val redoStack = ArrayDeque<Snapshot>()

    var tool: String = "ballpoint"
        private set
    var color: Int = Color.rgb(24, 24, 27)
        private set
    var strokeSize: Float = 5.5f
        private set
    var imageMode: Boolean = false
        private set
    var selectedImageId: String? = null
        private set

    var onDocumentChanged: (() -> Unit)? = null
    var onSelectionChanged: (() -> Unit)? = null

    private var scale = 1f
    private var offsetX = 0f
    private var offsetY = 0f
    private var currentStroke: HwStroke? = null
    private var lastPoint: HwPoint? = null
    private var eraserPoint: HwPoint? = null
    private var eraserUndoPushed = false
    private var eraserChanged = false
    private var imageDragMode = 0
    private var imageDragStartX = 0f
    private var imageDragStartY = 0f
    private var imageStartX = 0f
    private var imageStartY = 0f
    private var imageStartWidth = 0f
    private var imageStartHeight = 0f
    private var imageUndoPushed = false
    private var imageChanged = false

    init {
        isFocusable = true
        isClickable = true
        paperCanvas.drawRect(0f, 0f, document.canvasWidth, document.canvasHeight, paperPaint)
        val step = 28f
        var y = step
        while (y < document.canvasHeight) {
            var x = step
            while (x < document.canvasWidth) {
                paperCanvas.drawCircle(x, y, 1.15f, gridPaint)
                x += step
            }
            y += step
        }
        rebuildContent()
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        super.onSizeChanged(w, h, oldw, oldh)
        val availableW = w * 0.96f
        val availableH = h * 0.94f
        scale = min(availableW / document.canvasWidth, availableH / document.canvasHeight).coerceAtLeast(0.05f)
        offsetX = (w - document.canvasWidth * scale) / 2f
        offsetY = (h - document.canvasHeight * scale) / 2f
    }

    private fun toCanvasX(x: Float): Float = (x - offsetX) / scale
    private fun toCanvasY(y: Float): Float = (y - offsetY) / scale

    fun setTool(nextTool: String) {
        tool = if (nextTool == "eraser" || nextTool == "ballpoint" || nextTool == "fountain" || nextTool == "pencil") nextTool else "ballpoint"
        imageMode = false
        selectedImageId = null
        eraserPoint = null
        onSelectionChanged?.invoke()
        invalidate()
    }

    fun setColor(nextColor: Int) {
        color = nextColor
    }

    fun setStrokeSize(size: Float) {
        strokeSize = size.coerceIn(1f, 40f)
    }

    val canUndo: Boolean get() = undoStack.isNotEmpty()
    val canRedo: Boolean get() = redoStack.isNotEmpty()

    fun undo(): Boolean {
        val snapshot = undoStack.removeLastOrNull() ?: return false
        redoStack.addLast(snapshotOfCurrent())
        restore(snapshot)
        return true
    }

    fun redo(): Boolean {
        val snapshot = redoStack.removeLastOrNull() ?: return false
        undoStack.addLast(snapshotOfCurrent())
        restore(snapshot)
        return true
    }

    fun addImage(dataUrl: String, bitmap: Bitmap) {
        pushUndo()
        val maxWidth = document.canvasWidth * 0.55f
        val maxHeight = document.canvasHeight * 0.55f
        val ratio = min(maxWidth / bitmap.width, maxHeight / bitmap.height)
        val width = max(32f, bitmap.width * ratio)
        val height = max(32f, bitmap.height * ratio)
        val layer = HwImageLayer(
            id = UUID.randomUUID().toString(),
            dataUrl = dataUrl,
            naturalWidth = bitmap.width,
            naturalHeight = bitmap.height,
            x = (document.canvasWidth - width) / 2f,
            y = (document.canvasHeight - height) / 2f,
            width = width,
            height = height,
            crop = null,
            bitmap = bitmap
        )
        document.imageLayers.add(layer)
        selectedImageId = layer.id
        imageMode = true
        rebuildContent()
        onSelectionChanged?.invoke()
        onDocumentChanged?.invoke()
        invalidate()
    }

    fun deleteSelectedImage(): Boolean {
        val id = selectedImageId ?: return false
        val index = document.imageLayers.indexOfFirst { it.id == id }
        if (index < 0) return false
        pushUndo()
        document.imageLayers.removeAt(index)
        selectedImageId = null
        imageMode = false
        rebuildContent()
        onSelectionChanged?.invoke()
        onDocumentChanged?.invoke()
        invalidate()
        return true
    }

    private fun snapshotOfCurrent(): Snapshot {
        return Snapshot(
            strokes = document.strokes.map { stroke ->
                stroke.copy(points = stroke.points.map { it.copy() }.toMutableList())
            },
            images = document.imageLayers.map { it.copy() }
        )
    }

    private fun pushUndo() {
        undoStack.addLast(snapshotOfCurrent())
        while (undoStack.size > 40) undoStack.removeFirst()
        redoStack.clear()
    }

    private fun restore(snapshot: Snapshot) {
        document.strokes.clear()
        document.strokes.addAll(snapshot.strokes.map { stroke ->
            stroke.copy(points = stroke.points.map { it.copy() }.toMutableList())
        })
        document.imageLayers.clear()
        document.imageLayers.addAll(snapshot.images.map { it.copy() })
        currentStroke = null
        lastPoint = null
        eraserPoint = null
        imageMode = false
        selectedImageId = null
        liveCanvas.drawColor(Color.TRANSPARENT, PorterDuff.Mode.CLEAR)
        rebuildContent()
        onSelectionChanged?.invoke()
        onDocumentChanged?.invoke()
        invalidate()
    }

    private fun rebuildContent() {
        contentCanvas.drawColor(Color.TRANSPARENT, PorterDuff.Mode.CLEAR)
        for (layer in document.imageLayers) {
            drawImageLayer(contentCanvas, layer)
        }
        for (stroke in document.strokes) {
            drawStroke(contentCanvas, stroke)
        }
    }

    private fun drawImageLayer(canvas: Canvas, layer: HwImageLayer) {
        val crop = layer.crop
        if (crop != null) {
            val sx = (crop.x * layer.bitmap.width).coerceIn(0f, layer.bitmap.width.toFloat())
            val sy = (crop.y * layer.bitmap.height).coerceIn(0f, layer.bitmap.height.toFloat())
            val sw = (crop.width * layer.bitmap.width).coerceAtLeast(1f)
            val sh = (crop.height * layer.bitmap.height).coerceAtLeast(1f)
            canvas.drawBitmap(
                layer.bitmap,
                Rect(sx.toInt(), sy.toInt(), (sx + sw).toInt(), (sy + sh).toInt()),
                RectF(layer.x, layer.y, layer.x + layer.width, layer.y + layer.height),
                null
            )
        } else {
            canvas.drawBitmap(
                layer.bitmap,
                null,
                RectF(layer.x, layer.y, layer.x + layer.width, layer.y + layer.height),
                null
            )
        }
    }

    private fun alphaFor(toolName: String): Int = when (toolName) {
        "pencil" -> 150
        else -> 255
    }

    private fun pressureFactor(toolName: String, pressure: Float): Float {
        val p = pressure.coerceIn(0.05f, 2f)
        return when (toolName) {
            "fountain" -> (0.62f + 0.48f * p).coerceIn(0.45f, 1.8f)
            "pencil" -> (0.86f + 0.22f * p).coerceIn(0.6f, 1.5f)
            else -> (0.78f + 0.28f * p).coerceIn(0.55f, 1.6f)
        }
    }

    private fun drawStroke(canvas: Canvas, stroke: HwStroke) {
        if (stroke.points.isEmpty()) return
        strokePaint.color = stroke.color
        strokePaint.alpha = alphaFor(stroke.tool)
        if (stroke.points.size == 1) {
            val point = stroke.points[0]
            strokePaint.style = Paint.Style.FILL
            canvas.drawCircle(
                point.x,
                point.y,
                stroke.size * pressureFactor(stroke.tool, point.pressure) / 2f,
                strokePaint
            )
            strokePaint.style = Paint.Style.STROKE
            return
        }
        var previous = stroke.points[0]
        for (index in 1 until stroke.points.size) {
            val point = stroke.points[index]
            strokePaint.strokeWidth = max(
                0.8f,
                stroke.size * pressureFactor(stroke.tool, (previous.pressure + point.pressure) / 2f)
            )
            canvas.drawLine(previous.x, previous.y, point.x, point.y, strokePaint)
            previous = point
        }
    }

    private fun drawLiveSegment(from: HwPoint, to: HwPoint) {
        val stroke = currentStroke ?: return
        strokePaint.color = stroke.color
        strokePaint.alpha = alphaFor(stroke.tool)
        strokePaint.strokeWidth = max(
            0.8f,
            stroke.size * pressureFactor(stroke.tool, (from.pressure + to.pressure) / 2f)
        )
        liveCanvas.drawLine(from.x, from.y, to.x, to.y, strokePaint)
        dotPaint.color = stroke.color
        dotPaint.alpha = alphaFor(stroke.tool)
        liveCanvas.drawCircle(to.x, to.y, strokePaint.strokeWidth / 2f, dotPaint)
        postInvalidateOnAnimation()
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        canvas.drawColor(Color.rgb(17, 18, 20))
        canvas.save()
        canvas.translate(offsetX, offsetY)
        canvas.scale(scale, scale)
        canvas.drawBitmap(paperBitmap, 0f, 0f, null)
        canvas.drawBitmap(contentBitmap, 0f, 0f, null)
        canvas.drawBitmap(liveBitmap, 0f, 0f, null)

        val selected = document.imageLayers.firstOrNull { it.id == selectedImageId }
        if (selected != null) {
            val inset = 2f / scale
            canvas.drawRoundRect(
                selected.x - inset,
                selected.y - inset,
                selected.x + selected.width + inset,
                selected.y + selected.height + inset,
                10f,
                10f,
                selectionPaint
            )
            canvas.drawCircle(selected.x + selected.width, selected.y + selected.height, 8f / scale, handlePaint)
        }

        eraserPoint?.let { point ->
            canvas.drawCircle(point.x, point.y, 18f, eraserCursorPaint)
        }
        canvas.restore()
    }

    override fun onTouchEvent(event: MotionEvent): Boolean {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP &&
            (event.actionMasked == MotionEvent.ACTION_DOWN || event.actionMasked == MotionEvent.ACTION_MOVE)
        ) {
            requestUnbufferedDispatch(event)
        }
        val x = toCanvasX(event.x)
        val y = toCanvasY(event.y)
        when {
            imageMode -> handleImageTouch(event, x, y)
            tool == "eraser" -> handleEraserTouch(event, x, y)
            else -> handleDrawTouch(event, x, y)
        }
        return true
    }

    private fun handleDrawTouch(event: MotionEvent, x: Float, y: Float) {
        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                pushUndo()
                val stroke = HwStroke(
                    id = UUID.randomUUID().toString(),
                    tool = tool,
                    color = color,
                    size = strokeSize,
                    points = mutableListOf()
                )
                currentStroke = stroke
                lastPoint = null
                liveCanvas.drawColor(Color.TRANSPARENT, PorterDuff.Mode.CLEAR)
                addPoint(stroke, x, y, event.pressure, event.eventTime)
            }
            MotionEvent.ACTION_MOVE -> {
                val stroke = currentStroke ?: return
                for (historyIndex in 0 until event.historySize) {
                    addPoint(
                        stroke,
                        toCanvasX(event.getHistoricalX(0, historyIndex)),
                        toCanvasY(event.getHistoricalY(0, historyIndex)),
                        event.getHistoricalPressure(0, historyIndex),
                        event.getHistoricalEventTime(historyIndex)
                    )
                }
                addPoint(stroke, x, y, event.pressure, event.eventTime)
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                val stroke = currentStroke ?: return
                addPoint(stroke, x, y, event.pressure, event.eventTime)
                if (stroke.points.isNotEmpty()) {
                    document.strokes.add(stroke)
                    drawStroke(contentCanvas, stroke)
                    onDocumentChanged?.invoke()
                }
                currentStroke = null
                lastPoint = null
                liveCanvas.drawColor(Color.TRANSPARENT, PorterDuff.Mode.CLEAR)
                invalidate()
            }
        }
    }

    private fun addPoint(stroke: HwStroke, x: Float, y: Float, pressure: Float, time: Long) {
        val last = lastPoint
        if (last != null && hypot(x - last.x, y - last.y) < 0.75f) return
        val point = HwPoint(x, y, pressure.coerceIn(0.05f, 2f), time)
        if (last != null) drawLiveSegment(last, point)
        stroke.points.add(point)
        lastPoint = point
        postInvalidateOnAnimation()
    }

    private fun handleEraserTouch(event: MotionEvent, x: Float, y: Float) {
        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                eraserUndoPushed = false
                eraserChanged = false
                eraserPoint = HwPoint(x, y, 1f, event.eventTime)
                eraseAt(x, y)
            }
            MotionEvent.ACTION_MOVE -> {
                eraserPoint = HwPoint(x, y, 1f, event.eventTime)
                for (historyIndex in 0 until event.historySize) {
                    eraseAt(
                        toCanvasX(event.getHistoricalX(0, historyIndex)),
                        toCanvasY(event.getHistoricalY(0, historyIndex))
                    )
                }
                eraseAt(x, y)
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                eraserPoint = null
                if (eraserChanged) onDocumentChanged?.invoke()
                eraserUndoPushed = false
                invalidate()
            }
        }
        postInvalidateOnAnimation()
    }

    private fun eraseAt(x: Float, y: Float) {
        val radius = 18f
        val matches = document.strokes.filter { stroke ->
            stroke.points.any { point ->
                hypot(point.x - x, point.y - y) <= radius + stroke.size / 2f
            }
        }
        if (matches.isEmpty()) return
        if (!eraserUndoPushed) {
            pushUndo()
            eraserUndoPushed = true
        }
        document.strokes.removeAll(matches.toSet())
        eraserChanged = true
        rebuildContent()
        onDocumentChanged?.invoke()
    }

    private fun handleImageTouch(event: MotionEvent, x: Float, y: Float) {
        val selected = document.imageLayers.firstOrNull { it.id == selectedImageId }
        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                if (selected != null) {
                    val handleDistance = hypot(x - (selected.x + selected.width), y - (selected.y + selected.height))
                    if (handleDistance <= 28f) {
                        imageDragMode = 2
                        beginImageDrag(selected, x, y)
                        return
                    }
                }
                val hit = document.imageLayers.lastOrNull { layer ->
                    x >= layer.x && x <= layer.x + layer.width && y >= layer.y && y <= layer.y + layer.height
                }
                if (hit != null) {
                    selectedImageId = hit.id
                    imageDragMode = 1
                    beginImageDrag(hit, x, y)
                    onSelectionChanged?.invoke()
                    invalidate()
                } else {
                    imageMode = false
                    selectedImageId = null
                    imageDragMode = 0
                    onSelectionChanged?.invoke()
                    invalidate()
                }
            }
            MotionEvent.ACTION_MOVE -> {
                val layer = document.imageLayers.firstOrNull { it.id == selectedImageId } ?: return
                if (imageDragMode == 0) return
                val dx = x - imageDragStartX
                val dy = y - imageDragStartY
                if (!imageUndoPushed && hypot(dx, dy) > 1.5f) {
                    pushUndo()
                    imageUndoPushed = true
                }
                if (imageDragMode == 1) {
                    layer.x = (imageStartX + dx).coerceIn(0f, max(0f, document.canvasWidth - layer.width))
                    layer.y = (imageStartY + dy).coerceIn(0f, max(0f, document.canvasHeight - layer.height))
                } else {
                    val ratio = if (imageStartHeight > 0f) imageStartWidth / imageStartHeight else 1f
                    val nextWidth = max(32f, imageStartWidth + dx)
                    val nextHeight = max(32f, nextWidth / max(0.001f, ratio))
                    layer.width = min(nextWidth, document.canvasWidth - layer.x)
                    layer.height = min(nextHeight, document.canvasHeight - layer.y)
                }
                imageChanged = true
                rebuildContent()
                postInvalidateOnAnimation()
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                if (imageChanged) onDocumentChanged?.invoke()
                imageChanged = false
                imageUndoPushed = false
                imageDragMode = 0
                invalidate()
            }
        }
    }

    private fun beginImageDrag(layer: HwImageLayer, x: Float, y: Float) {
        imageDragStartX = x
        imageDragStartY = y
        imageStartX = layer.x
        imageStartY = layer.y
        imageStartWidth = layer.width
        imageStartHeight = layer.height
        imageUndoPushed = false
        imageChanged = false
    }

    fun toDocumentJson(): org.json.JSONObject = HandwritingCodec.toJson(document)
}
