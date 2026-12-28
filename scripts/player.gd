extends Node2D

var game            # ссылка на Game (задаётся в _ready через get_parent/Game)
var platforms := []

# состояние физики (порт HTML5-версии)
var pos := Vector2.ZERO
var vel := Vector2.ZERO
var radius := 5.0
var state := "free"
var web := {}
var facing := 1
var leg_phase := 0.0
var score := 0
var trail := []
var bugs := []
var tex: Texture

const GRAV = 0.18
const TERMINAL = 6.0
const JUMP = 3.2
const WALK = 1.2
const CLIMB = 1.1
const AIR = 0.14
const MAX_WEB = 360.0
const MIN_WEB = 30.0
const WEB_PUMP = 0.10
const WEB_REEL = 1.7
const GRAB = 8.0

var SPAWN := Vector2(90, 1000)

func _ready():
	texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	tex = load("res://sprites/spider.png")

func _process(_delta):
	queue_redraw()

func respawn():
	pos = SPAWN
	vel = Vector2.ZERO
	web = {}
	state = "free"
	trail.clear()

func init_bugs():
	randomize()
	bugs.clear()
	for i in range(6):
		spawn_bug()

func state_name() -> String:
	match state:
		"free": return "Свободное падение"
		"ground": return "На земле"
		"climb": return "Лазание"
		"contact": return "Цепляние"
		"web": return "На паутине"
	return state

func step(mvec: Vector2, wheld: bool, wtarget: Vector2):
	var ix = mvec.x
	var iy = mvec.y
	var il = mvec.length()
	if il > 1:
		ix /= il; iy /= il; il = 1.0
	if ix > 0.15: facing = 1
	elif ix < -0.15: facing = -1

	if state == "web":
		web_step(ix, iy, wheld)
	else:
		var contact = resolve_player()
		if contact == null:
			contact = grab_if_needed(ix, iy, il)
		if contact != null:
			var n = contact
			var outward = ix * n.x + iy * n.y
			if il > 0.2 and outward < 0.4:
				state = "climb"
				var tx = -n.y
				var ty = n.x
				var t = ix * tx + iy * ty
				vel = Vector2(tx, ty) * t * CLIMB
				add_trail()
			elif n.y < -0.5:
				state = "ground"
				if iy < -0.5:
					vel.y = -JUMP
					state = "free"
				else:
					vel.y = min(vel.y + GRAV, 0.0)
				vel.x = ix * WALK
			else:
				state = "contact"
				vel.y += GRAV
				vel.x = ix * AIR
		else:
			state = "free"
			vel.y = min(vel.y + GRAV, TERMINAL)
			vel.x = ix * AIR
		pos += vel
		resolve_player()

	pos.x = clamp(pos.x, radius, game.WORLD_W - radius)
	pos.y = clamp(pos.y, radius, game.WORLD_H - radius)
	update_bugs()
	if il > 0.1 or state == "climb":
		leg_phase += 0.35
	else:
		leg_phase += 0.04

func web_step(ix, iy, wheld):
	vel.y = min(vel.y + GRAV, TERMINAL)
	var ax = web["ax"]; var ay = web["ay"]
	var dx = pos.x - ax; var dy = pos.y - ay
	var d = sqrt(dx*dx + dy*dy)
	if d < 0.0001: d = 0.0001
	var nx = dx/d; var ny = dy/d
	var tx = -ny; var ty = nx
	var pump = ix*tx + iy*ty
	vel.x += tx * pump * WEB_PUMP
	vel.y += ty * pump * WEB_PUMP
	if wheld:
		web["len"] = max(MIN_WEB, web["len"] - WEB_REEL)
	pos += vel
	dx = pos.x - ax; dy = pos.y - ay
	d = sqrt(dx*dx + dy*dy)
	if d > web["len"]:
		var n2x = dx/d; var n2y = dy/d
		pos.x = ax + n2x * web["len"]
		pos.y = ay + n2y * web["len"]
		var vr = vel.x*n2x + vel.y*n2y
		if vr > 0:
			vel.x -= n2x*vr
			vel.y -= n2y*vr
	vel *= 0.999

func try_attach_web(tx, ty):
	var dx = tx - pos.x; var dy = ty - pos.y
	var d = sqrt(dx*dx + dy*dy)
	if d < 1:
		tx = pos.x; ty = pos.y - MAX_WEB; dx = 0; dy = -MAX_WEB; d = MAX_WEB
	if d > MAX_WEB:
		tx = pos.x + dx/d*MAX_WEB; ty = pos.y + dy/d*MAX_WEB; d = MAX_WEB
	web = {"ax": tx, "ay": ty, "len": max(d, MIN_WEB)}
	state = "web"

func detach_or_jump():
	if state == "web":
		state = "free"
		web = {}
	elif state == "climb" or state == "ground":
		vel.y = -JUMP
		state = "free"

func add_trail():
	if trail.is_empty() or pos.distance_to(trail[trail.size()-1]) > 4:
		trail.push_back(pos)
		if trail.size() > 500:
			trail.pop_front()

func surface_query(px, py, extra):
	var best = null
	var rr = radius + extra
	for pl in platforms:
		var cx = clamp(px, pl.position.x, pl.position.x + pl.size.x)
		var cy = clamp(py, pl.position.y, pl.position.y + pl.size.y)
		var dx = px - cx; var dy = py - cy
		var d2 = dx*dx + dy*dy
		if d2 < rr*rr:
			var d = sqrt(d2)
			if d < 0.0001: d = 0.0001
			var nx = dx/d; var ny = dy/d
			var pen = radius - d
			if best == null or pen > best.pen:
				best = {"nx": nx, "ny": ny, "pen": pen, "cx": cx, "cy": cy}
	return best

func resolve_player():
	var best = surface_query(pos.x, pos.y, 0)
	if best != null and best.pen > 0:
		pos.x += best.nx * best.pen
		pos.y += best.ny * best.pen
		return Vector2(best.nx, best.ny)
	return null

func grab_if_needed(ix, iy, il):
	if il < 0.2:
		return null
	var q = surface_query(pos.x, pos.y, GRAB)
	if q != null and q.pen > -GRAB:
		if ix*q.nx + iy*q.ny > -0.25:
			pos.x = q.cx + q.nx*radius
			pos.y = q.cy + q.ny*radius
			return Vector2(q.nx, q.ny)
	return null

func spawn_bug():
	bugs.push_back({
		"x": 240.0 + randf()*(game.WORLD_W - 480.0),
		"y": 200.0 + randf()*(game.WORLD_H - 400.0),
		"vx": (randf()-0.5)*0.6,
		"vy": (randf()-0.5)*0.4,
		"ph": randf()*6.28
	})

func update_bugs():
	for i in range(bugs.size()-1, -1, -1):
		var b = bugs[i]
		b.ph += 0.05
		b.x += b.vx + sin(b.ph)*0.2
		b.y += b.vy + cos(b.ph*0.7)*0.15
		b.x = clamp(b.x, 20.0, game.WORLD_W-20.0)
		b.y = clamp(b.y, 160.0, game.WORLD_H-40.0)
		if pos.distance_to(Vector2(b.x, b.y)) < radius + 6:
			bugs.remove_at(i)
			score += 1
			spawn_bug()

func _draw():
	var cam = game.get_camera()
	draw_set_transform(-cam, 0, Vector2.ONE)
	draw_rect(Rect2(pos.x - radius, pos.y + radius + 1, radius*2, 1), Color(0,0,0,0.25))
	if tex != null:
		draw_texture(tex, pos - Vector2(10, 10) + Vector2(0, sin(leg_phase)*0.4))
	if state == "web":
		draw_line(Vector2(web["ax"], web["ay"]), pos, Color(0.92,0.96,1.0,0.85), 1)
		draw_rect(Rect2(web["ax"]-1, web["ay"]-1, 2, 2), Color(0.81,0.91,1.0))
