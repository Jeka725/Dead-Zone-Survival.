extends Node2D

const VIEW_W = 480
const VIEW_H = 270
const WORLD_W = 1920
const WORLD_H = 1080

var platforms := []
var cam := Vector2.ZERO
var started := false

var player
var world
var ui

# ввод
var move_vec := Vector2.ZERO
var web_held := false
var web_target := Vector2.ZERO
var joy_id := -1
var joy_origin := Vector2.ZERO
var joy_pos := Vector2.ZERO

func _ready():
	player = $Player
	world = $World
	ui = $UI
	player.game = self
	world.game = self
	ui.game = self
	platforms = [
		Rect2(0, 1020, 1920, 60),    # земля
		Rect2(0, 120, 1920, 40),     # потолок
		Rect2(0, 160, 40, 860),      # левая стена
		Rect2(1880, 160, 40, 860),   # правая стена
		Rect2(360, 820, 280, 30),
		Rect2(720, 640, 260, 30),
		Rect2(1080, 720, 280, 30),
		Rect2(1420, 540, 260, 30),
		Rect2(520, 440, 240, 30),
		Rect2(900, 360, 200, 360),   # центральная башня
		Rect2(260, 560, 200, 28),
		Rect2(1600, 800, 200, 28),
		Rect2(1240, 300, 220, 28),
	]
	player.platforms = platforms
	world.platforms = platforms
	player.respawn()
	player.init_bugs()
	cam = get_camera()

func _process(_delta):
	if not started:
		return
	var kb := Vector2.ZERO
	if Input.is_action_pressed("ui_left"): kb.x -= 1
	if Input.is_action_pressed("ui_right"): kb.x += 1
	if Input.is_action_pressed("ui_up"): kb.y -= 1
	if Input.is_action_pressed("ui_down"): kb.y += 1
	if joy_id == -1:
		move_vec = kb
	cam = get_camera()

func _physics_process(_delta):
	if not started:
		return
	player.step(move_vec, web_held, web_target)

func get_camera() -> Vector2:
	var c = player.pos - Vector2(VIEW_W, VIEW_H) * 0.5
	c.x = clamp(c.x, 0, WORLD_W - VIEW_W)
	c.y = clamp(c.y, 0, WORLD_H - VIEW_H)
	return c

func screen_to_world(p: Vector2) -> Vector2:
	return p + cam

func _input(event):
	if not started:
		return
	if event is InputEventScreenTouch or event is InputEventScreenDrag:
		var p = event.position
		if event is InputEventScreenTouch and event.pressed:
			if p.x < VIEW_W * 0.5:
				joy_id = event.index
				joy_origin = p
				joy_pos = p
				move_vec = Vector2.ZERO
			else:
				web_held = true
				web_target = screen_to_world(p)
				player.try_attach_web(web_target.x, web_target.y)
		elif event is InputEventScreenDrag and event.index == joy_id:
			joy_pos = p
			var d = joy_pos - joy_origin
			if d.length() > 34:
				d = d.normalized() * 34
			move_vec = d / 34
		elif event is InputEventScreenTouch and not event.pressed:
			if event.index == joy_id:
				joy_id = -1
				move_vec = Vector2.ZERO
			else:
				web_held = false
				if player.state == "web":
					player.detach_or_jump()
	elif event is InputEventMouseButton:
		if event.button_index == MOUSE_BUTTON_LEFT:
			if event.pressed:
				web_held = true
				web_target = screen_to_world(event.position)
				player.try_attach_web(web_target.x, web_target.y)
			else:
				web_held = false
				if player.state == "web":
					player.detach_or_jump()
	elif event is InputEventKey and event.pressed:
		if event.keycode == KEY_SPACE:
			player.detach_or_jump()
		if event.keycode == KEY_R:
			player.respawn()
