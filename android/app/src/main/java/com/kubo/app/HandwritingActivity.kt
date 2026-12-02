package com.kubo.app

import android.app.AlertDialog
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.ImageDecoder
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.text.InputType
import android.view.Gravity
import android.view.ViewGroup
import android.view.WindowManager
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.FileProvider
import androidx.core.view.WindowCompat
import org.json.JSONObject
import java.io.File
import kotlin.math.roundToInt

class HandwritingActivity : AppCompatActivity() {
    companion object {
        const val EXTRA_INPUT_PATH = "inputPath"
        const val EXTRA_OUTPUT_PATH = "outputPath"
        private const val ACCENT = 0xFF02A3FE.toInt()
        private const val SURFACE = 0xFF111214.toInt()
        private const val SURFACE_RAISED = 0xFF1B1C20.toInt()
        private const val MUTED = 0xFFA1A1AA.toInt()
    }

    private lateinit var editorView: HandwritingView
    private lateinit var titleInput: EditText
    private lateinit var undoButton: TextView
    private lateinit var redoButton: TextView
    private lateinit var insertImageButton: TextView
    private lateinit var deleteImageButton: TextView
    private lateinit var penOnlyButton: TextView
    private val toolButtons = linkedMapOf<String, TextView>()
    private val colorSwatches = linkedMapOf<Int, android.view.View>()
    private var zh = true
    private var defaultTitle = "手写笔记"
    private var pendingCameraUri: Uri? = null
    private var pendingCameraFile: File? = null

    private val takePicture = registerForActivityResult(ActivityResultContracts.TakePicture()) { success ->
        if (success) pendingCameraUri?.let { insertImageFromUri(it) }
        pendingCameraUri = null
        pendingCameraFile?.delete()
        pendingCameraFile = null
    }

    private val pickImage = registerForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        uri?.let { insertImageFromUri(it) }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, true)
        window.statusBarColor = SURFACE
        window.navigationBarColor = SURFACE
        WindowCompat.getInsetsController(window, window.decorView).isAppearanceLightStatusBars = false
        window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS)

        val inputPath = intent.getStringExtra(EXTRA_INPUT_PATH)
        if (inputPath.isNullOrBlank()) {
            finish()
            return
        }
        val payload = try {
            JSONObject(File(inputPath).readText())
        } catch (_: Exception) {
            toast("无法读取手写数据")
            finish()
            return
        }
        val data = payload.optJSONObject("data") ?: JSONObject()
        val notebook = HandwritingCodec.parse(data)
        HandwritingCodec.upgradeResolution(notebook)
        zh = payload.optString("language", "zh") != "en"
        defaultTitle = if (zh) "手写笔记" else "Handwriting"
        val initialTitle = payload.optString("title").trim().ifBlank { defaultTitle }

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(SURFACE)
        }

        val topBar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(12), dp(6), dp(12), dp(6))
            setBackgroundColor(SURFACE_RAISED)
        }
        val cancel = actionText(if (zh) "取消" else "Cancel", MUTED).apply {
            setOnClickListener { cancelAndFinish() }
        }
        titleInput = EditText(this).apply {
            setText(initialTitle)
            setSingleLine(true)
            inputType = InputType.TYPE_CLASS_TEXT
            textSize = 17f
            setTextColor(Color.WHITE)
            setHintTextColor(MUTED)
            hint = defaultTitle
            background = null
            setPadding(dp(12), 0, dp(12), 0)
        }
        val done = actionText(if (zh) "完成" else "Done", Color.WHITE).apply {
            background = pill(ACCENT, 18)
            setPadding(dp(18), dp(8), dp(18), dp(8))
            setOnClickListener { saveAndFinish() }
        }
        topBar.addView(cancel, LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, dp(44)))
        topBar.addView(titleInput, LinearLayout.LayoutParams(0, dp(48), 1f))
        topBar.addView(done, LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, dp(40)))
        root.addView(topBar)

        editorView = HandwritingView(this, notebook)
        val canvasContainer = FrameLayout(this).apply {
            setBackgroundColor(SURFACE)
        }
        canvasContainer.addView(editorView, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        root.addView(canvasContainer, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))

        val toolbarScroll = HorizontalScrollView(this).apply {
            isHorizontalScrollBarEnabled = false
            setBackgroundColor(SURFACE_RAISED)
        }
        val toolbar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(10), dp(8), dp(10), dp(8))
        }
        addToolButton(toolbar, "ballpoint", if (zh) "圆珠笔" else "Ballpoint")
        addToolButton(toolbar, "fountain", if (zh) "钢笔" else "Fountain")
        addToolButton(toolbar, "pencil", if (zh) "铅笔" else "Pencil")
        addToolButton(toolbar, "eraser", if (zh) "橡皮" else "Eraser")
        penOnlyButton = toolbarText(if (zh) "仅笔" else "Pen only").apply {
            setOnClickListener {
                editorView.setStylusOnly(!editorView.stylusOnly)
                updateToolbar()
            }
        }
        toolbar.addView(penOnlyButton)
        addSpacer(toolbar)
        for (color in listOf(0xFF18181B.toInt(), 0xFF02A3FE.toInt(), 0xFFEF4444.toInt(), 0xFF22C55E.toInt())) {
            addColorSwatch(toolbar, color)
        }
        addSpacer(toolbar)
        undoButton = toolbarText(if (zh) "撤销" else "Undo").apply { setOnClickListener { if (editorView.undo()) updateToolbar() } }
        redoButton = toolbarText(if (zh) "重做" else "Redo").apply { setOnClickListener { if (editorView.redo()) updateToolbar() } }
        toolbar.addView(undoButton)
        toolbar.addView(redoButton)
        insertImageButton = toolbarText(if (zh) "插图" else "Image").apply { setOnClickListener { showImageMenu() } }
        deleteImageButton = toolbarText(if (zh) "删除图片" else "Delete image").apply {
            visibility = android.view.View.GONE
            setOnClickListener { if (editorView.deleteSelectedImage()) updateToolbar() }
        }
        toolbar.addView(insertImageButton)
        toolbar.addView(deleteImageButton)
        toolbarScroll.addView(toolbar)
        root.addView(toolbarScroll)

        setContentView(root)
        editorView.onDocumentChanged = { updateToolbar() }
        editorView.onSelectionChanged = { updateToolbar() }
        updateToolbar()
    }

    private fun saveAndFinish() {
        val outputPath = intent.getStringExtra(EXTRA_OUTPUT_PATH)
        if (outputPath.isNullOrBlank()) {
            finish()
            return
        }
        try {
            val title = titleInput.text?.toString()?.trim().orEmpty().ifBlank { defaultTitle }
            val payload = JSONObject()
                .put("title", title)
                .put("data", editorView.toNotebookJson())
            File(outputPath).writeText(payload.toString())
            setResult(RESULT_OK, Intent().putExtra(EXTRA_OUTPUT_PATH, outputPath))
        } catch (error: Exception) {
            toast(error.message ?: "保存失败")
            setResult(RESULT_CANCELED)
        }
        finish()
    }

    private fun cancelAndFinish() {
        setResult(RESULT_CANCELED)
        finish()
    }

    override fun onBackPressed() {
        cancelAndFinish()
    }

    private fun addToolButton(parent: LinearLayout, toolId: String, label: String) {
        val button = toolbarText(label).apply {
            setOnClickListener {
                editorView.setTool(toolId)
                editorView.setStrokeSize(
                    when (toolId) {
                        "fountain" -> 7.5f
                        "pencil" -> 4.5f
                        else -> 5.5f
                    }
                )
                updateToolbar()
            }
        }
        toolButtons[toolId] = button
        parent.addView(button)
    }

    private fun addColorSwatch(parent: LinearLayout, color: Int) {
        val size = dp(30)
        val swatch = android.view.View(this).apply {
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(color)
                setStroke(dp(2), Color.TRANSPARENT)
            }
            setOnClickListener {
                editorView.setColor(color)
                updateToolbar()
            }
        }
        val params = LinearLayout.LayoutParams(size, size)
        params.marginStart = dp(6)
        params.marginEnd = dp(6)
        parent.addView(swatch, params)
        colorSwatches[color] = swatch
    }

    private fun addSpacer(parent: LinearLayout) {
        val spacer = android.view.View(this)
        val params = LinearLayout.LayoutParams(dp(1), dp(26))
        params.marginStart = dp(6)
        params.marginEnd = dp(6)
        spacer.setBackgroundColor(0x22FFFFFF)
        parent.addView(spacer, params)
    }

    private fun toolbarText(label: String): TextView {
        return TextView(this).apply {
            text = label
            textSize = 13f
            setTextColor(Color.WHITE)
            gravity = Gravity.CENTER
            setPadding(dp(12), dp(8), dp(12), dp(8))
            background = pill(Color.TRANSPARENT, 16)
        }
    }

    private fun actionText(label: String, textColor: Int): TextView {
        return TextView(this).apply {
            text = label
            textSize = 14f
            setTextColor(textColor)
            gravity = Gravity.CENTER
            setPadding(dp(12), dp(8), dp(12), dp(8))
        }
    }

    private fun updateToolbar() {
        for ((toolId, button) in toolButtons) {
            val active = !editorView.imageMode && editorView.tool == toolId
            button.background = pill(if (active) accentSoft() else Color.TRANSPARENT, 16)
            button.setTextColor(if (active) ACCENT else Color.WHITE)
        }
        for ((color, swatch) in colorSwatches) {
            val active = !editorView.imageMode && editorView.color == color
            (swatch.background as? GradientDrawable)?.setStroke(dp(if (active) 3 else 2), if (active) Color.WHITE else Color.TRANSPARENT)
        }
        undoButton.isEnabled = editorView.canUndo
        redoButton.isEnabled = editorView.canRedo
        undoButton.alpha = if (editorView.canUndo) 1f else 0.35f
        redoButton.alpha = if (editorView.canRedo) 1f else 0.35f
        penOnlyButton.background = pill(if (editorView.stylusOnly) accentSoft() else Color.TRANSPARENT, 16)
        penOnlyButton.setTextColor(if (editorView.stylusOnly) ACCENT else Color.WHITE)
        insertImageButton.background = pill(if (editorView.imageMode) accentSoft() else Color.TRANSPARENT, 16)
        deleteImageButton.visibility = if (editorView.imageMode && editorView.selectedImageId != null) android.view.View.VISIBLE else android.view.View.GONE
    }

    private fun showImageMenu() {
        editorView.enterImageMode()
        updateToolbar()
        val items = if (zh) arrayOf("拍照", "从相册选择") else arrayOf("Take photo", "Choose from gallery")
        AlertDialog.Builder(this)
            .setItems(items) { _, which ->
                if (which == 0) takePhoto() else pickImage.launch("image/*")
            }
            .show()
    }

    private fun takePhoto() {
        try {
            val file = File(cacheDir, "kubo-handwriting-${System.currentTimeMillis()}.jpg")
            pendingCameraFile = file
            val uri = FileProvider.getUriForFile(this, "$packageName.fileprovider", file)
            pendingCameraUri = uri
            takePicture.launch(uri)
        } catch (error: Exception) {
            toast(error.message ?: "无法打开相机")
        }
    }

    private fun insertImageFromUri(uri: Uri) {
        try {
            val bitmap = decodeBitmap(uri) ?: return
            val (dataUrl, scaled) = HandwritingCodec.encodeBitmap(bitmap)
            editorView.addImage(dataUrl, scaled)
            updateToolbar()
        } catch (error: Exception) {
            toast(error.message ?: "无法读取图片")
        }
    }

    private fun decodeBitmap(uri: Uri): Bitmap? {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val source = ImageDecoder.createSource(contentResolver, uri)
            ImageDecoder.decodeBitmap(source) { decoder, _, _ ->
                decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
            }
        } else {
            contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it) }
        }
    }

    private fun pill(color: Int, radiusDp: Int): GradientDrawable {
        return GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = dp(radiusDp).toFloat()
            setColor(color)
        }
    }

    private fun accentSoft(): Int = Color.argb(46, 2, 163, 254)

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).roundToInt()

    private fun toast(message: String) {
        Toast.makeText(this, message, Toast.LENGTH_SHORT).show()
    }
}
