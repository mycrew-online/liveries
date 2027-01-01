#!/bin/sh
# Cessna 172 G1000 (MSFS 2024) MyCrew liveries, from design to package sources.
#   scripts/c172-package.sh build     art -> textures -> decal glTF -> checks, thumbnails
#   scripts/c172-package.sh sources   copy into c172/PackageSources
#   scripts/c172-package.sh compile   fspackagetool + assemble into c172/Packages (MSFS 2024 must be closed)
# Position maps and geometry (once, or after the kit's .blend changes):
#   scripts/blender-low.sh -b --python blender/c172_posmap.py -- work/c172/posmap work/ref
# Nothing here installs into Community.
set -e
cd "$(dirname "$0")/.."
W=$(cygpath -m "$PWD")
B=scripts/blender-low.sh
# BRAND=mycrew (default), knktr or dreambuiltsim picks the design set (designs/<brand>172.mjs).
# variant:registration:livery name
BRAND=${BRAND:-mycrew}
case "$BRAND" in
knktr) LIVERIES="a:OK-KTA:Pure b:OK-KTB:Christmas c:OK-KTC:MyCrew x KNKTR" OWNER=KNKTR ;;
dreambuiltsim) LIVERIES="a:OK-DBP:Hex Cut b:OK-DBQ:Night Rig c:OK-DBR:Split-Flap d:OK-DBS:Big Dial e:OK-DBT:Hold Short" OWNER=DreamBuiltSim ;;
*) LIVERIES="a:OK-MCA:Cheatline b:OK-MCB:Navy Tail c:OK-MCC:Hex Trail" OWNER=MyCrew ;;
esac
SRC=c172/PackageSources/SimObjects/Airplanes/asobo_c172sp_g1000/Liveries/$OWNER

# ONLY=ab limits build to those variants, so several builds can run side by side.
each() { echo "$LIVERIES" | sed 's/ \([a-z]\):/\n\1:/g' | grep "^[${ONLY:-a-z}]:"; }

case "$1" in
build)
	each | while IFS=: read v reg name; do
		d=${BRAND}172-$v
		rm -rf "work/art/$d" # no stale layers from an earlier design
		node scripts/render-art.mjs $d c172 work/art/$d 500 --proof
		$B -b --factory-startup --python "$W/blender/c172_composite.py" -- "$W/work/c172/posmap" "$W/work/ref/c172.json" "$W/work/art/$d" "$W/work/c172/tex/$d" | grep -E "TEX|Error"
		$B -b --python "$W/blender/c172_preview.py" -- "$W/work/c172/tex/$d/preview" "$W/work/c172/prev/$d" | grep -E "Error" || true
		rm -rf "work/c172/export/$d"
		$B -b --factory-startup --python "$W/blender/c172_export.py" -- "$W/work/c172/tex/$d" "$W/work/c172/export/$d" | grep -E "EXPORTED|Error"
		$B -b --python "$W/blender/c172_verify.py" -- "$W/work/c172/export/$d" "$W/work/c172/verify/$d" | grep -E "WORST|Error"
		# Far LODs: every decal in model space (the stock lower LODs have no door nodes).
		rm -rf "work/c172/export-far/$d"
		C172_ALL_STATIC=1 $B -b --factory-startup --python "$W/blender/c172_export.py" -- "$W/work/c172/tex/$d" "$W/work/c172/export-far/$d" | grep -E "EXPORTED|Error"
	done ;;
sources)
	each | while IFS=: read v reg name; do
		d=${BRAND}172-$v id=$(echo "$BRAND-c172-$reg" | tr 'A-Z' 'a-z')
		L=$SRC/$id
		rm -rf "$L"; mkdir -p "$L/thumbnail"
		cp -r work/c172/export/$d/. "$L/"
		cp work/c172/verify/$d/thumbnail/*.png "$L/thumbnail/"
		cat > "$L/livery.cfg" <<CFG
[Version]
major = 1
minor = 0

[General]
name = "$OWNER $name $reg"

[Selection]
required_tags = "wheels"
CFG
		echo "sources $L"
	done ;;
compile)
	# fspackagetool has no livery asset group, so each livery part compiles as
	# a temporary GroundVehicle SimObject (optimized glTF + KTX2), and
	# scripts/c172-assemble.mjs puts the parts together as the livery package
	# c172/Packages/<brand>-livery-c172. Works from work/c172/export.
	if tasklist //FI "IMAGENAME eq FlightSimulator2024.exe" | grep -qi FlightSimulator2024; then
		echo "MSFS 2024 is running: close it before compiling" >&2
		exit 1
	fi
	P=work/c172/build/$BRAND
	rm -rf "$P"; mkdir -p "$P/PackageDefinitions"
	groups=""
	for v in $(each | cut -d: -f1); do
		for part in airframe door_copilot tail far; do
			src=work/c172/export/${BRAND}172-$v/model.$part
			[ $part = far ] && src=work/c172/export-far/${BRAND}172-$v/model.airframe
			[ -d "$src" ] || continue
			n=TMP_${v}_$part d=$P/PackageSources/SimObjects/GroundVehicles/TMP_${v}_$part
			mkdir -p "$d/model" "$d/texture"
			cp "$src"/LIVERY_LOD00.* "$d/model/"
			cp work/c172/export/${BRAND}172-$v/texture/* "$d/texture/"
			printf '[models]\nnormal=%s.xml\n' "$n" > "$d/model/model.cfg"
			printf '<?xml version="1.0" encoding="utf-8"?>\n<ModelInfo>\n\t<LODS>\n\t\t<LOD minSize="0" ModelFile="LIVERY_LOD00.gltf"/>\n\t</LODS>\n</ModelInfo>\n' > "$d/model/$n.xml"
			printf '[VERSION]\nmajor = 1\nminor = 0\n\n[fltsim.0]\ntitle = %s\nmodel =\ntexture =\n\n[General]\ncategory = "GroundVehicle"\n' "$n" > "$d/sim.cfg"
			groups="$groups<AssetGroup Name=\"$n\"><Type Version=\"0\">SimObject</Type><Flags><FSXCompatibility>false</FSXCompatibility></Flags><AssetDir>PackageSources\\SimObjects\\GroundVehicles\\$n\\</AssetDir><OutputDir>SimObjects\\GroundVehicles\\$n\\</OutputDir></AssetGroup>"
		done
	done
	printf '<?xml version="1.0" encoding="utf-8"?>\n<AssetPackage Version="0.1.0"><ItemSettings><ContentType>MISC</ContentType><Title>C172 livery parts</Title><Manufacturer/><Creator>MyCrew</Creator></ItemSettings><Flags><VisibleInStore>false</VisibleInStore><CanBeReferenced>false</CanBeReferenced></Flags><PackageOrderHint>CUSTOM_SIMOBJECTS</PackageOrderHint><AssetGroups>%s</AssetGroups></AssetPackage>\n' "$groups" > "$P/PackageDefinitions/parts.xml"
	printf '<?xml version="1.0" encoding="utf-8"?>\n<Project Version="2" Name="parts" FolderName="Packages" MetadataFolderName="PackagesMetadata"><OutputDirectory>.</OutputDirectory><TemporaryOutputDirectory>_PackageInt</TemporaryOutputDirectory><Packages><Package>PackageDefinitions\\parts.xml</Package></Packages></Project>\n' > "$P/Parts.xml"
	"/c/MSFS 2024 SDK/Tools/bin/fspackagetool.exe" "$(cygpath -w "$PWD/$P/Parts.xml")" -nopause -rebuild || true
	BRAND=$BRAND OWNER=$OWNER LIVERIES="$LIVERIES" node scripts/c172-assemble.mjs "$P/Packages/parts/SimObjects/GroundVehicles" "c172/Packages/$BRAND-livery-c172" ;;
*) sed -n 2,8p "$0"; exit 1 ;;
esac
