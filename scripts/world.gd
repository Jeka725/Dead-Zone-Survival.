extends Node2D

var game          # задаётся в _ready через get_parent()
var platforms := []
var dirt_tex: Texture
var grass_tex: Texture
var bug_tex: Texture
var fire_tex: Texture
var fireflies := []

func _ready():
	game = get_parent()
	texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	dirt_tex = load("res://sprites/tile_dirt.png")
	grass_tex = load("res://sprites/tile_grass.png")
	bug_tex = load("res://sprites/bug.png")
	fire_tex = load("res://sprites/firefly.png")
	randomize()
	for i in range(24):
		fireflies.append({
			"x": randf()*game.WORLD_W,
			"y": randf()*game.WORLD_H,
			"ph": randf()*6.28
		})

func _process(delta):
	for fl in fireflies:
		fl.ph += delta * 2.0
	queue_redraw()

func _draw():
	if game == null:
		return
	var cam = game.get_camera()
	# фон (экранные координаты)
	draw_set_transform(Vector2.ZERO, 0, Vector2.ONE)
	draw_rect(Rect2(0, 0, game.VIEW_W, game.VIEW_H), Color(0.11,0.16,0.29))
	draw_hills(-cam.x*0.25, Color(0.15,0.29,0.33), 360, game.VIEW_H-40, 70)
	draw_hills(-cam.x*0.45, Color(0.12,0.23,0.27), 260, game.VIEW_H-20, 60)
	# мир (с учётом камеры)
	draw_set_transform(-cam, 0, Vector2.ONE)
	for pl in platforms:
		draw_platform(pl)
	if game.player.trail.size() > 1:
		for i in range(1, game.player.trail.size()):
			draw_line(game.player.trail[i-1], game.player.trail[i], Color(0.9,0.94,1.0,0.22), 1)
	for b in game.player.bugs:
		if bug_tex != null:
			draw_texture(bug_tex, Vector2(b.x-5, b.y-4))
	for i in range(fireflies.size()):
		var fl = fireflies[i]
		var a = 0.25 + 0.5*abs(sin(fl.ph))
		if fire_tex != null:
			draw_texture(fire_tex, Vector2(fl.x-3, fl.y-3), Color(1,1,1,a))

func draw_platform(pl):
	var x0 = pl.position.x; var y0 = pl.position.y
	var w = pl.size.x; var h = pl.size.y
	var ts = 16
	if dirt_tex != null:
		for yy in range(int(y0+4), int(y0+h), ts):
			for xx in range(int(x0), int(x0+w), ts):
				var tw = min(ts, x0+w - xx)
				var th = min(ts, y0+h - yy)
				draw_texture_rect_region(dirt_tex, Rect2(xx, yy, tw, th), Rect2(0,0,tw,th))
	if grass_tex != null:
		for xx in range(int(x0), int(x0+w), ts):
			var tw = min(ts, x0+w - xx)
			draw_texture_rect_region(grass_tex, Rect2(xx, y0, tw, 6), Rect2(0,0,tw,6))

func draw_hills(off, color, step, base, height):
	draw_set_transform(Vector2.ZERO, 0, Vector2.ONE)
	var o = fmod(off, step)
	if o < 0: o += step
	var x = -step + o
	while x < game.VIEW_W + step:
		var cx = x + step*0.5
		draw_rect(Rect2(x, base, step, game.VIEW_H - base), color)
		draw_circle(Vector2(cx, base), height*0.5, color)
		x += step
