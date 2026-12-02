package com.kubo.app

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BlurMaskFilter
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.DashPathEffect
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.Rect
import android.graphics.RectF
import android.os.Build
import android.view.MotionEvent
import android.view.VelocityTracker
import android.view.View
import android.widget.OverScroller
import java.util.UUID
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min

class HandwritingView(context: Context, val notebook: HwNotebook) : View(context) {
    private data class Snapshot(val pageIndex: Int, val strokes: List<HwStroke>, val images: List<HwImageLayer>)

    private val pageWidth = notebook.pages.first().canvasWidth
    private val pageHeight = notebook.pages.first().canvasHeight
    private val pageGap = 40f
    private val pageStride = pageHeight + pageGap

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
    private val pencilBlur = BlurMaskFilter(1.3f, BlurMaskFilter.Blur.NORMAL)
    private val eraserCursorPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        color = Color.rgb(2, 163, 254)
        strokeWidth = 2.2f
    }
    private val pageLabelPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.WHITE
        textSize = dp(16f)
    }
    private val progressRingPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        color = Color.rgb(2, 163, 254)
        strokeWidth = dp(4f)
    }

    private val paperBitmap = Bitmap.createBitmap(pageWidth.toInt().coerceAtLeast(1), pageHeight.toInt().coerceAtLeast(1), Bitmap.Config.RGB_565)
    private val paperCanvas = Canvas(paperBitmap)
    private val activeBitmap = Bitmap.createBitmap(paperBitmap.width, paperBitmap.height, Bitmap.Config.ARGB_8888)
    private val activeCanvas = Canvas(activeBitmap)
    private val liveBitmap = Bitmap.createBitmap(paperBitmap.width, paperBitmap.height, Bitmap.Config.ARGB_8888)
    private val liveCanvas = Canvas(liveBitmap)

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
    var stylusOnly: Boolean = true
        private set

    var onDocumentChanged: (() -> Unit)? = null
    var onSelectionChanged: (() -> Unit)? = null

    private var activePageIndex = 0
    private val page: HwPage get() = notebook.pages[activePageIndex]

    private var baseScale = 1f
    private var zoom = 1f
    private var scale = 1f
    private var offsetX = 0f
    private var scrollY = 0f
    private var maxScroll = 0f
    private var pageLabelAlpha = 0f
    private var pageLabelTarget = 0f
    private var labelPageIndex = 0
    private var pullProgress = 0f

    private var gestureMode = 0
    private var gestureStartY = 0f
    private var gestureStartScroll = 0f
    private var pinchStartDistance = 1f
    private var pinchStartZoom = 1f
    private var pinchFocusY = 0f
    private val flingScroller = OverScroller(context)
    private var velocityTracker: VelocityTracker? = null
    private var flinging = false

    private var currentStroke: HwStroke? = null
    private var livePageIndex = 0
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
        paperCanvas.drawRect(0f, 0f, pageWidth, pageHeight, paperPaint)
        val step = 28f
        var y = step
        while (y < pageHeight) {
            var x = step
            while (x < pageWidth) {
                paperCanvas.drawCircle(x, y, 1.15f, gridPaint)
                x += step
            }
            y += step
        }
        rebuildActivePage()
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        super.onSizeChanged(w, h, oldw, oldh)
        baseScale = min(w * 0.94f / pageWidth, h * 0.94f / pageHeight).coerceAtLeast(0.05f)
        updateScale()
        clampScroll()
    }

    private fun updateScale() {
        scale = baseScale * zoom
        offsetX = (width - pageWidth * scale) / 2f
        maxScroll = max(0f, ((notebook.pages.size * pageStride) - pageGap) * scale - height)
    }

    private fun clampScroll() {
        updateScale()
        scrollY = scrollY.coerceIn(0f, maxScroll)
    }

    private fun pageTop(index: Int): Float = index * pageStride * scale - scrollY

    private fun pageAtY(viewY: Float): Pair<Int, Float>? {
        val contentY = (viewY + scrollY) / scale
        val index = (contentY / pageStride).toInt()
        if (index !in notebook.pages.indices) return null
        val localY = contentY - index * pageStride
        if (localY > pageHeight) return null
        return index to localY
    }

    private fun toPageX(viewX: Float): Float = (viewX - offsetX) / scale

    fun setTool(nextTool: String) {
        tool = if (nextTool == "eraser" || nextTool == "ballpoint" || nextTool == "fountain" || nextTool == "pencil") nextTool else "ballpoint"
        imageMode = false
        selectedImageId = null
        eraserPoint = null
        rebuildActivePage()
        onSelectionChanged?.invoke()
        invalidate()
    }

    fun enterImageMode() {
        imageMode = true
        selectedImageId = null
        eraserPoint = null
        rebuildActivePage()
        onSelectionChanged?.invoke()
        invalidate()
    }

    fun setColor(nextColor: Int) { color = nextColor }
    fun setStrokeSize(size: Float) { strokeSize = size.coerceIn(1f, 40f) }
    fun setStylusOnly(enabled: Boolean) { stylusOnly = enabled }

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
        val maxWidth = pageWidth * 0.55f
        val maxHeight = pageHeight * 0.55f
        val ratio = min(maxWidth / bitmap.width, maxHeight / bitmap.height)
        val width = max(32f, bitmap.width * ratio)
        val height = max(32f, bitmap.height * ratio)
        val layer = HwImageLayer(
            id = UUID.randomUUID().toString(),
            dataUrl = dataUrl,
            naturalWidth = bitmap.width,
            naturalHeight = bitmap.height,
            x = (pageWidth - width) / 2f,
            y = (pageHeight - height) / 2f,
            width = width,
            height = height,
            crop = null,
            bitmap = bitmap
        )
        page.imageLayers.add(layer)
        selectedImageId = layer.id
        imageMode = true
        rebuildActivePage()
        onSelectionChanged?.invoke()
        onDocumentChanged?.invoke()
        invalidate()
    }

    fun deleteSelectedImage(): Boolean {
        val id = selectedImageId ?: return false
        val index = page.imageLayers.indexOfFirst { it.id == id }
        if (index < 0) return false
        pushUndo()
        page.imageLayers.removeAt(index)
        selectedImageId = null
        imageMode = false
        rebuildActivePage()
        onSelectionChanged?.invoke()
        onDocumentChanged?.invoke()
        invalidate()
        return true
    }

    private fun snapshotOfCurrent(): Snapshot = Snapshot(
        pageIndex = activePageIndex,
        strokes = page.strokes.map { stroke -> stroke.copy(points = stroke.points.map { it.copy() }.toMutableList()) },
        images = page.imageLayers.map { it.copy() }
    )

    private fun pushUndo() {
        undoStack.addLast(snapshotOfCurrent())
        while (undoStack.size > 40) undoStack.removeFirst()
        redoStack.clear()
    }

    private fun restore(snapshot: Snapshot) {
        activePageIndex = snapshot.pageIndex.coerceIn(notebook.pages.indices)
        val target = page
        target.strokes.clear()
        target.strokes.addAll(snapshot.strokes.map { stroke -> stroke.copy(points = stroke.points.map { it.copy() }.toMutableList()) })
        target.imageLayers.clear()
        target.imageLayers.addAll(snapshot.images.map { it.copy() })
        currentStroke = null
        lastPoint = null
        eraserPoint = null
        imageMode = false
        selectedImageId = null
        liveCanvas.drawColor(Color.TRANSPARENT, PorterDuff.Mode.CLEAR)
        rebuildActivePage()
        onSelectionChanged?.invoke()
        onDocumentChanged?.invoke()
        invalidate()
    }

    private fun switchActivePage(index: Int) {
        if (index !in notebook.pages.indices || index == activePageIndex) return
        activePageIndex = index
        undoStack.clear()
        redoStack.clear()
        currentStroke = null
        lastPoint = null
        imageMode = false
        selectedImageId = null
        rebuildActivePage()
        onSelectionChanged?.invoke()
    }

    private fun rebuildActivePage() {
        activeCanvas.drawColor(Color.TRANSPARENT, PorterDuff.Mode.CLEAR)
        for (layer in page.imageLayers) {
            if (layer.id != selectedImageId) drawImageLayer(activeCanvas, layer)
        }
        for (stroke in page.strokes) drawStroke(activeCanvas, stroke)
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
            canvas.drawBitmap(layer.bitmap, null, RectF(layer.x, layer.y, layer.x + layer.width, layer.y + layer.height), null)
        }
    }

    private fun alphaFor(toolName: String): Int = when (toolName) {
        "pencil" -> 118
        "fountain" -> 245
        else -> 255
    }

    private fun pressureFactor(toolName: String, pressure: Float): Float {
        val p = pressure.coerceIn(0.05f, 2f)
        return when (toolName) {
            "fountain" -> (0.32f + 0.86f * p).coerceIn(0.28f, 1.9f)
            "pencil" -> (0.78f + 0.2f * p).coerceIn(0.55f, 1.3f)
            else -> (0.92f + 0.1f * p).coerceIn(0.75f, 1.35f)
        }
    }

    private fun drawStroke(canvas: Canvas, stroke: HwStroke) {
        if (stroke.points.isEmpty()) return
        strokePaint.color = stroke.color
        strokePaint.alpha = alphaFor(stroke.tool)
        strokePaint.maskFilter = if (stroke.tool == "pencil") pencilBlur else null
        if (stroke.points.size == 1) {
            val point = stroke.points[0]
            strokePaint.style = Paint.Style.FILL
            canvas.drawCircle(point.x, point.y, stroke.size * pressureFactor(stroke.tool, point.pressure) / 2f, strokePaint)
            strokePaint.style = Paint.Style.STROKE
            strokePaint.maskFilter = null
            return
        }
        var previous = stroke.points[0]
        for (index in 1 until stroke.points.size) {
            val point = stroke.points[index]
            strokePaint.strokeWidth = max(0.8f, stroke.size * pressureFactor(stroke.tool, (previous.pressure + point.pressure) / 2f))
            canvas.drawLine(previous.x, previous.y, point.x, point.y, strokePaint)
            previous = point
        }
        strokePaint.maskFilter = null
    }

    private fun drawLiveSegment(from: HwPoint, to: HwPoint) {
        val stroke = currentStroke ?: return
        strokePaint.color = stroke.color
        strokePaint.alpha = alphaFor(stroke.tool)
        strokePaint.maskFilter = if (stroke.tool == "pencil") pencilBlur else null
        strokePaint.strokeWidth = max(0.8f, stroke.size * pressureFactor(stroke.tool, (from.pressure + to.pressure) / 2f))
        liveCanvas.drawLine(from.x, from.y, to.x, to.y, strokePaint)
        dotPaint.color = stroke.color
        dotPaint.alpha = alphaFor(stroke.tool)
        liveCanvas.drawCircle(to.x, to.y, strokePaint.strokeWidth / 2f, dotPaint)
        strokePaint.maskFilter = null
        postInvalidateOnAnimation()
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        canvas.drawColor(Color.rgb(17, 18, 20))
        for (index in notebook.pages.indices) {
            val top = pageTop(index)
            if (top > height || top + pageHeight * scale < 0f) continue
            canvas.save()
            canvas.translate(offsetX, top)
            canvas.scale(scale, scale)
            canvas.drawBitmap(paperBitmap, 0f, 0f, null)
            if (index == activePageIndex || index == livePageIndex) {
                val currentPage = notebook.pages[index]
                if (index == activePageIndex) {
                    canvas.drawBitmap(activeBitmap, 0f, 0f, null)
                } else {
                    for (layer in currentPage.imageLayers) drawImageLayer(canvas, layer)
                    for (stroke in currentPage.strokes) drawStroke(canvas, stroke)
                }
                if (index == livePageIndex) canvas.drawBitmap(liveBitmap, 0f, 0f, null)
                val selected = currentPage.imageLayers.firstOrNull { it.id == selectedImageId }
                if (selected != null) {
                    if (index == activePageIndex) drawImageLayer(canvas, selected)
                    val inset = 2f / scale
                    canvas.drawRoundRect(selected.x - inset, selected.y - inset, selected.x + selected.width + inset, selected.y + selected.height + inset, 10f, 10f, selectionPaint)
                    canvas.drawCircle(selected.x + selected.width, selected.y + selected.height, 8f / scale, handlePaint)
                }
            } else {
                val currentPage = notebook.pages[index]
                for (layer in currentPage.imageLayers) drawImageLayer(canvas, layer)
                for (stroke in currentPage.strokes) drawStroke(canvas, stroke)
            }
            canvas.restore()
        }

        if (pageLabelAlpha > 0.01f) {
            pageLabelPaint.alpha = (pageLabelAlpha * 255).toInt().coerceIn(0, 255)
            val label = "${labelPageIndex + 1} / ${notebook.pages.size}"
            canvas.drawText(label, dp(16f), height - dp(16f), pageLabelPaint)
        }
        if (pullProgress > 0f) {
            val radius = dp(26f)
            val cx = width / 2f
            val cy = height - dp(70f)
            canvas.drawArc(RectF(cx - radius, cy - radius, cx + radius, cy + radius), -90f, 360f * pullProgress, false, progressRingPaint)
        }
        if (pageLabelAlpha != pageLabelTarget) {
            pageLabelAlpha += if (pageLabelTarget > pageLabelAlpha) 0.12f else -0.12f
            pageLabelAlpha = pageLabelAlpha.coerceIn(0f, 1f)
            postInvalidateOnAnimation()
        }
    }

    override fun onTouchEvent(event: MotionEvent): Boolean {
        val toolType = event.getToolType(0)
        val isPen = toolType == MotionEvent.TOOL_TYPE_STYLUS || toolType == MotionEvent.TOOL_TYPE_ERASER
        if (!isPen && stylusOnly && !imageMode) {
            handlePageGesture(event)
            return true
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP &&
            (event.actionMasked == MotionEvent.ACTION_DOWN || event.actionMasked == MotionEvent.ACTION_MOVE)
        ) {
            requestUnbufferedDispatch(event)
        }
        val pageHit = pageAtY(event.y) ?: return true
        if (event.actionMasked == MotionEvent.ACTION_DOWN) {
            switchActivePage(pageHit.first)
            livePageIndex = pageHit.first
        }
        val x = toPageX(event.x)
        val y = pageHit.second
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
                val stroke = HwStroke(UUID.randomUUID().toString(), tool, color, strokeSize, mutableListOf())
                currentStroke = stroke
                lastPoint = null
                liveCanvas.drawColor(Color.TRANSPARENT, PorterDuff.Mode.CLEAR)
                addPoint(stroke, x, y, event.pressure, event.eventTime)
            }
            MotionEvent.ACTION_MOVE -> {
                val stroke = currentStroke ?: return
                for (h in 0 until event.historySize) {
                    addPoint(stroke, toPageX(event.getHistoricalX(0, h)), pageAtY(event.getHistoricalY(0, h))?.second ?: y, event.getHistoricalPressure(0, h), event.getHistoricalEventTime(h))
                }
                addPoint(stroke, x, y, event.pressure, event.eventTime)
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                val stroke = currentStroke ?: return
                addPoint(stroke, x, y, event.pressure, event.eventTime)
                if (stroke.points.isNotEmpty()) {
                    page.strokes.add(stroke)
                    drawStroke(activeCanvas, stroke)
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
                for (h in 0 until event.historySize) {
                    eraseAt(toPageX(event.getHistoricalX(0, h)), pageAtY(event.getHistoricalY(0, h))?.second ?: y)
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
        val matches = page.strokes.filter { stroke -> stroke.points.any { hypot(it.x - x, it.y - y) <= 18f + stroke.size / 2f } }
        if (matches.isEmpty()) return
        if (!eraserUndoPushed) {
            pushUndo()
            eraserUndoPushed = true
        }
        page.strokes.removeAll(matches.toSet())
        eraserChanged = true
        rebuildActivePage()
        onDocumentChanged?.invoke()
    }

    private fun handleImageTouch(event: MotionEvent, x: Float, y: Float) {
        val selected = page.imageLayers.firstOrNull { it.id == selectedImageId }
        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                if (selected != null) {
                    val d = hypot(x - (selected.x + selected.width), y - (selected.y + selected.height))
                    if (d <= 28f) {
                        imageDragMode = 2
                        beginImageDrag(selected, x, y)
                        return
                    }
                }
                val hit = page.imageLayers.lastOrNull { x >= it.x && x <= it.x + it.width && y >= it.y && y <= it.y + it.height }
                if (hit != null) {
                    selectedImageId = hit.id
                    imageDragMode = 1
                    beginImageDrag(hit, x, y)
                    rebuildActivePage()
                    onSelectionChanged?.invoke()
                    invalidate()
                } else {
                    imageMode = false
                    selectedImageId = null
                    imageDragMode = 0
                    rebuildActivePage()
                    onSelectionChanged?.invoke()
                    invalidate()
                }
            }
            MotionEvent.ACTION_MOVE -> {
                val layer = page.imageLayers.firstOrNull { it.id == selectedImageId } ?: return
                if (imageDragMode == 0) return
                val dx = x - imageDragStartX
                val dy = y - imageDragStartY
                if (!imageUndoPushed && hypot(dx, dy) > 1.5f) {
                    pushUndo()
                    imageUndoPushed = true
                }
                if (imageDragMode == 1) {
                    layer.x = (imageStartX + dx).coerceIn(0f, max(0f, pageWidth - layer.width))
                    layer.y = (imageStartY + dy).coerceIn(0f, max(0f, pageHeight - layer.height))
                } else {
                    val ratio = if (imageStartHeight > 0f) imageStartWidth / imageStartHeight else 1f
                    val nextWidth = max(32f, imageStartWidth + dx)
                    val nextHeight = max(32f, nextWidth / max(0.001f, ratio))
                    layer.width = min(nextWidth, pageWidth - layer.x)
                    layer.height = min(nextHeight, pageHeight - layer.y)
                }
                imageChanged = true
                postInvalidateOnAnimation()
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                if (imageChanged) {
                    rebuildActivePage()
                    onDocumentChanged?.invoke()
                }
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

    private fun handlePageGesture(event: MotionEvent) {
        if (event.actionMasked == MotionEvent.ACTION_DOWN) {
            flingScroller.abortAnimation()
            flinging = false
            velocityTracker?.recycle()
            velocityTracker = VelocityTracker.obtain()
        }
        velocityTracker?.addMovement(event)
        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                gestureMode = 1
                gestureStartY = event.y
                gestureStartScroll = scrollY
                pageLabelTarget = 1f
                labelPageIndex = pageAtY(height / 2f)?.first ?: activePageIndex
                invalidate()
            }
            MotionEvent.ACTION_POINTER_DOWN -> {
                if (event.pointerCount >= 2) {
                    gestureMode = 2
                    pinchStartDistance = hypot(event.getX(0) - event.getX(1), event.getY(0) - event.getY(1)).coerceAtLeast(1f)
                    pinchStartZoom = zoom
                    pinchFocusY = (event.getY(0) + event.getY(1)) / 2f
                    gestureStartScroll = scrollY
                    pageLabelTarget = 1f
                }
            }
            MotionEvent.ACTION_MOVE -> {
                if (gestureMode == 2 && event.pointerCount >= 2) {
                    val distance = hypot(event.getX(0) - event.getX(1), event.getY(0) - event.getY(1)).coerceAtLeast(1f)
                    val oldScale = baseScale * zoom
                    val contentFocus = (pinchFocusY + scrollY) / oldScale
                    zoom = (pinchStartZoom * distance / pinchStartDistance).coerceIn(1f, 4f)
                    updateScale()
                    scrollY = (contentFocus * scale - pinchFocusY).coerceIn(0f, maxScroll)
                    labelPageIndex = pageAtY(height / 2f)?.first ?: activePageIndex
                } else if (gestureMode == 1) {
                    val dy = event.y - gestureStartY
                    val wanted = gestureStartScroll - dy
                    if (wanted > maxScroll) {
                        val over = wanted - maxScroll
                        scrollY = maxScroll + over * 0.35f
                        pullProgress = (over / (height * 0.35f)).coerceIn(0f, 1f)
                    } else {
                        scrollY = wanted.coerceIn(0f, maxScroll)
                        pullProgress = 0f
                    }
                    labelPageIndex = pageAtY(height / 2f)?.first ?: activePageIndex
                }
                invalidate()
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                val wasPullFull = pullProgress >= 0.99f
                if (wasPullFull) addPage()
                if (!wasPullFull && gestureMode == 1 && event.actionMasked == MotionEvent.ACTION_UP) {
                    velocityTracker?.computeCurrentVelocity(1000)
                    val velocityY = velocityTracker?.yVelocity ?: 0f
                    if (abs(velocityY) > dp(240f)) {
                        flinging = true
                        pageLabelTarget = 1f
                        flingScroller.fling(
                            0,
                            scrollY.toInt(),
                            0,
                            (-velocityY).toInt(),
                            0,
                            0,
                            0,
                            maxScroll.toInt()
                        )
                    } else {
                        pageLabelTarget = 0f
                    }
                } else {
                    pageLabelTarget = 0f
                }
                pullProgress = 0f
                gestureMode = 0
                clampScroll()
                switchActivePage(labelPageIndex)
                velocityTracker?.recycle()
                velocityTracker = null
                invalidate()
            }
        }
    }

    override fun computeScroll() {
        if (flingScroller.computeScrollOffset()) {
            scrollY = flingScroller.currY.toFloat()
            labelPageIndex = pageAtY(height / 2f)?.first ?: activePageIndex
            postInvalidateOnAnimation()
        } else if (flinging) {
            flinging = false
            pageLabelTarget = 0f
            scrollY = scrollY.coerceIn(0f, maxScroll)
            switchActivePage(labelPageIndex)
            invalidate()
        }
    }

    fun addPage(): Boolean {
        val base = notebook.pages.last()
        notebook.pages.add(HwPage(UUID.randomUUID().toString(), base.canvasWidth, base.canvasHeight, mutableListOf(), mutableListOf()))
        activePageIndex = notebook.pages.lastIndex
        livePageIndex = activePageIndex
        undoStack.clear()
        redoStack.clear()
        rebuildActivePage()
        updateScale()
        scrollY = maxScroll
        onSelectionChanged?.invoke()
        onDocumentChanged?.invoke()
        invalidate()
        return true
    }

    fun toNotebookJson(): org.json.JSONObject = HandwritingCodec.toJson(notebook)

    private fun dp(value: Float): Float = value * resources.displayMetrics.density
}
