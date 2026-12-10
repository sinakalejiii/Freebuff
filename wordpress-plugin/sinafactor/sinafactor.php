<?php
/**
 * Plugin Name: سینا فاکتور
 * Plugin URI: https://example.com/sinafactor
 * Description: سامانه فاکتور، فروش، انبار و حسابداری سینا فاکتور — نمایش کامل برنامه داخل وردپرس با شورت‌کد [sina_factor].
 * Version: 2.0.0
 * Requires at least: 6.0
 * Requires PHP: 7.4
 * Author: Sina Factor
 * Text Domain: sinafactor
 */

defined( 'ABSPATH' ) || exit;

define( 'SINA_FACTOR_VERSION', '2.0.0' );
define( 'SINA_FACTOR_FILE', __FILE__ );
define( 'SINA_FACTOR_DIR', plugin_dir_path( __FILE__ ) );
define( 'SINA_FACTOR_URL', plugin_dir_url( __FILE__ ) );

/**
 * Backend address. The React app talks to the Node API, not to WordPress,
 * so this must point at a running Sina Factor server.
 */
function sina_factor_api_url() {
	$url = get_option( 'sina_factor_api_url', '' );
	return untrailingslashit( $url );
}

/* -------------------------------- shortcode ------------------------------- */

function sina_factor_shortcode() {
	$manifest = SINA_FACTOR_DIR . 'assets/.vite/manifest.json';
	if ( ! file_exists( $manifest ) ) {
		return '<div style="padding:16px;border:1px solid #fecaca;background:#fef2f2;color:#991b1b;border-radius:10px;font-family:tahoma">'
			. 'فایل‌های ساخته‌شده سینا فاکتور در پوشه assets افزونه پیدا نشد. بسته افزونه را دوباره نصب کنید.'
			. '</div>';
	}

	sina_factor_enqueue();

	return '<div id="root" class="sina-factor-app" dir="rtl"></div>';
}
add_shortcode( 'sina_factor', 'sina_factor_shortcode' );

/* --------------------------------- assets --------------------------------- */

function sina_factor_enqueue() {
	$manifest_path = SINA_FACTOR_DIR . 'assets/.vite/manifest.json';
	if ( ! file_exists( $manifest_path ) ) {
		return;
	}

	$manifest = json_decode( file_get_contents( $manifest_path ), true );
	$entry    = null;
	foreach ( $manifest as $key => $item ) {
		if ( isset( $item['isEntry'] ) && $item['isEntry'] ) {
			$entry = $item;
			break;
		}
	}
	if ( ! $entry || empty( $entry['file'] ) ) {
		return;
	}

	$handle = 'sina-factor-app';
	wp_enqueue_script(
		$handle,
		SINA_FACTOR_URL . 'assets/' . $entry['file'],
		array(),
		SINA_FACTOR_VERSION,
		true
	);

	wp_script_add_data( $handle, 'strategy', 'defer' );
	wp_add_inline_script(
		$handle,
		'window.__SINA_HASH__ = true; window.__SINA_API__ = ' . wp_json_encode( sina_factor_api_url() ) . ';',
		'before'
	);

	foreach ( (array) ( $entry['css'] ?? array() ) as $i => $css ) {
		wp_enqueue_style( 'sina-factor-app-' . $i, SINA_FACTOR_URL . 'assets/' . $css, array(), SINA_FACTOR_VERSION );
	}
}

/* ------------------------------ page template ----------------------------- */

add_action( 'wp_enqueue_scripts', function () {
	if ( ! is_singular() ) {
		return;
	}
	$post = get_post();
	if ( $post && has_shortcode( $post->post_content, 'sina_factor' ) ) {
		sina_factor_enqueue();
	}
} );

/* ------------------------------- admin page ------------------------------- */

add_action( 'admin_menu', function () {
	add_options_page(
		'سینا فاکتور',
		'سینا فاکتور',
		'manage_options',
		'sina-factor',
		'sina_factor_settings_page'
	);
} );

add_action( 'admin_init', function () {
	register_setting( 'sina_factor', 'sina_factor_api_url', array(
		'type'              => 'string',
		'sanitize_callback' => 'esc_url_raw',
		'default'           => '',
	) );
} );

function sina_factor_settings_page() {
	if ( ! current_user_can( 'manage_options' ) ) {
		return;
	}
	?>
	<div class="wrap" dir="rtl">
		<h1>سینا فاکتور</h1>
		<p>برای نمایش برنامه در سایت، شورت‌کد <code>[sina_factor]</code> را در محتوای یک برگه قرار دهید.</p>
		<form action="options.php" method="post" style="max-width:640px">
			<?php settings_fields( 'sina_factor' ); ?>
			<table class="form-table">
				<tr>
					<th scope="row"><label for="sina_factor_api_url">آدرس API بک‌اند</label></th>
					<td>
						<input type="url" id="sina_factor_api_url" name="sina_factor_api_url"
							value="<?php echo esc_attr( get_option( 'sina_factor_api_url', '' ) ); ?>"
							placeholder="https://api.example.com" class="regular-text" dir="ltr" />
						<p class="description">آدرس سروری که <code>node server/index.js</code> روی آن اجرا می‌شود، بدون اسلش پایانی.</p>
					</td>
				</tr>
			</table>
			<?php submit_button( 'ذخیره تنظیمات' ); ?>
		</form>
		<hr />
		<h2>راهنمای راه‌اندازی</h2>
		<ol>
			<li>بک‌اند پروژه را روی یک سرور اجرا کنید (ویندوز: <code>start.bat</code>، لینوکس: <code>node server/index.js</code>).</li>
			<li>آدرس آن را در فیلد بالا وارد کنید، مثلاً <code dir="ltr">https://api.yoursite.com</code>.</li>
			<li>یک برگه بسازید و شورت‌کد <code>[sina_factor]</code> را در آن قرار دهید.</li>
			<li>ورود به برنامه با همان کاربران سینا فاکتور انجام می‌شود (ادمین کل: <code>admin</code>).</li>
		</ol>
	</div>
	<?php
}

/* --------------------------- full-width container ------------------------- */

add_action( 'wp_head', function () {
	if ( is_singular() ) {
		echo '<style>
			.sina-factor-app{min-height:70vh}
			.sina-factor-app *{box-sizing:border-box}
			body.sina-factor-page #content,body.sina-factor-page .site-content{max-width:none}
		</style>';
	}
} );
