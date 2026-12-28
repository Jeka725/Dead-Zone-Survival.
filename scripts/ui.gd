extends Control

var game
var state_label: Label
var score_label: Label
var start_screen: ColorRect

func _ready():
	game = get_parent()
	start_screen = ColorRect.new()
	start_screen.color = Color(0.03,0.05,0.09,0.92)
	start_screen.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(start_screen)

	var title = Label.new()
	title.text = "ПАУЧОК"
	title.add_theme_color_override("font_color", Color(1,0.68,0.37))
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	title.position = Vector2(game.VIEW_W/2 - 60, game.VIEW_H/2 - 80)
	title.size = Vector2(120, 22)
	start_screen.add_child(title)

	var info = Label.new()
	info.text = "Пиксельный симулятор карабканья, лазания и плетения.\nЛевая половина экрана — джойстик. Правая — паутина.\nНа ПК: WASD/стрелки, мышь — паутина, Пробел — отцепиться, R — респаун."
	info.add_theme_color_override("font_color", Color(0.9,0.93,0.97))
	info.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	info.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	info.position = Vector2(game.VIEW_W/2 - 150, game.VIEW_H/2 - 48)
	info.size = Vector2(300, 64)
	start_screen.add_child(info)

	var btn = Button.new()
	btn.text = "ИГРАТЬ"
	btn.position = Vector2(game.VIEW_W/2 - 50, game.VIEW_H/2 + 24)
	btn.size = Vector2(100, 30)
	btn.pressed.connect(_on_play)
	start_screen.add_child(btn)

	state_label = Label.new()
	state_label.add_theme_color_override("font_color", Color(0.85,0.9,0.96))
	state_label.position = Vector2(8, 8)
	add_child(state_label)

	score_label = Label.new()
	score_label.add_theme_color_override("font_color", Color(0.85,0.9,0.96))
	score_label.position = Vector2(8, 24)
	add_child(score_label)

	update_hud("Свободное падение", 0)

func _on_play():
	start_screen.visible = false
	game.started = true

func update_hud(state_text, sc):
	state_label.text = state_text
	score_label.text = "Поймано: " + str(sc)

func _process(_d):
	queue_redraw()
	if not game.started:
		return
	update_hud(game.player.state_name(), game.player.score)

func _draw():
	if not game.started:
		return
	if game.joy_id != -1:
		draw_circle(game.joy_origin, 22, Color(1,1,1,0.12))
		draw_arc(game.joy_origin, 22, 0, TAU, 32, Color(1,1,1,0.35))
		draw_circle(game.joy_pos, 9, Color(1,1,1,0.55))
	var bx = game.VIEW_W - 26
	var by = game.VIEW_H - 26
	draw_arc(Vector2(bx, by), 16, 0, TAU, 32, Color(0.7,0.86,1.0,0.5))
	if game.web_held:
		draw_arc(Vector2(bx, by), 18, 0, TAU, 32, Color(0.92,0.96,1.0,0.9))
