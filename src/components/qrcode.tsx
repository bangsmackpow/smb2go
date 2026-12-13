import { encode } from "uqr";

export function QrCode({
	value,
	className,
}: {
	value: string;
	className?: string;
}) {
	const { data } = encode(value, { ecc: "M", border: 2 });
	const size = data.length;
	const path = data
		.flatMap((row, y) =>
			row.map((filled, x) => (filled ? `M${x} ${y}h1v1h-1z` : "")),
		)
		.join("");
	return (
		<svg
			viewBox={`0 0 ${size} ${size}`}
			className={className}
			role="img"
			aria-label="Two-factor authentication QR code"
			shapeRendering="crispEdges"
		>
			<title>Two-factor authentication QR code</title>
			<rect width={size} height={size} fill="#ffffff" />
			<path d={path} fill="#0f172a" />
		</svg>
	);
}
