const STRINGS = {
  en: {
    'app.title': 'Stolarz — furniture designer',
    'btn.file': 'File', 'btn.new': 'New', 'btn.open': 'Open', 'btn.save': 'Save', 'btn.restoreDraft': 'Restore draft', 'btn.download': 'Download', 'btn.import': 'Import', 'btn.fbx': 'Export FBX',
    'btn.undo': '↶ Undo', 'btn.redo': '↷ Redo',
    'axis': 'Move', 'axis.free': 'Free', 'axis.dominant': 'Auto',
    'axis.desc.free': 'any direction', 'axis.desc.dominant': 'dominant axis', 'axis.desc.x': 'X axis only', 'axis.desc.y': 'vertical (Y) only', 'axis.desc.z': 'Z axis only',
    'grid': 'Grid', 'view': 'View', 'view.persp': 'Persp', 'grid.off': 'Off', 'grid.sub.off': 'no grid', 'grid.sub.01': 'very fine', 'grid.sub.1': 'default', 'grid.sub.10': '10 mm', 'grid.sub.100': '100 mm', 'view.quad': '4 views', 'view.top': 'Top', 'view.front': 'Front', 'view.side': 'Side', 'view.desc.persp': 'perspective view', 'view.desc.quad': 'top, side, front, persp', 'view.desc.top': 'top view', 'view.desc.front': 'front view', 'view.desc.side': 'side view', 'view.iso': 'Iso', 'view.desc.iso': 'isometric view', 'collision.resist': 'Collisions', 'snap.enabled': 'Snap to edges', 'snap.short': 'Snap', 'layer.all': 'All', 'layer.panels': 'Panels', 'layer.joints': 'Joints', 'layer.desc.all': 'panels & joints', 'layer.desc.panels': 'panels only', 'layer.desc.joints': 'connectors only', 'ray.fast': 'Ray: fast', 'ray.smooth': 'Ray: smooth', 'ray.best': 'Ray: best', 'render.normal': 'Normal', 'render.photo': 'Photo', 'render.raytracing': '--- Raytracing ---', 'render.rayFast': 'fast', 'render.raySmooth': 'smooth', 'render.rayBest': 'accurate', 'render.rayFastDenoise': 'fast +', 'render.raySmoothDenoise': 'smooth +', 'render.rayBestDenoise': 'accurate +', 'render.title': 'Render mode', 'render.desc.normal': 'fast preview', 'render.desc.photo': 'PBR, SSAO, HDRI', 'render.sub.spp': '1 spp', 'render.sub.sppd': '1 spp + denoise', 'render.sub.spp3': '3 spp', 'render.sub.spp3d': '3 spp + denoise', 'render.sub.spp6': '6 spp', 'render.sub.spp6d': '6 spp + denoise',
    'btn.bom': '📋 Parts list', 'btn.drc': '🔍 Check', 'btn.help': 'Help',
    'btn.xray': '👁 X-ray', 'btn.edges': '▦ Edges', 'btn.photo': 'Photo', 'btn.raytrace': '✨ Raytrace', 'btn.view': 'View', 'cmd.toggle': 'Command line',
    'user.loggedOut': 'not logged in', 'btn.login': 'Log in', 'btn.register': 'Register', 'btn.logout': 'Log out',
    'project.name': 'New project',
    'sec.elements': 'Elements', 'sec.hardware': 'Fittings & joints', 'sec.materials': 'Materials', 'sec.templates': 'Templates', 'sec.decorations': 'Decorations', 'sec.room': 'Room', 'sec.controls': 'Controls',
    'el.panel': 'Panel', 'el.door': 'Door', 'el.drawer': 'Drawer', 'el.frame': 'Frame',
    'btn.group': 'Group selected', 'btn.selectAll': 'Select all', 'btn.connect': 'Connect', 'connect.type': 'Joint type', 'connect.points': 'Points per joint', 'connect.cancel': 'Cancel',
    'hw.confirmat': 'Confirmat', 'hw.eccentric': 'Eccentric', 'hw.hinge': 'Hinge', 'hw.suspension': 'Suspension',
    'btn.addMaterial': '+ New material',
    'tpl.cabinet': 'Cabinet', 'tpl.wardrobe': 'Wardrobe', 'tpl.shelf': 'Shelving unit', 'tpl.chest': 'Chest of drawers', 'tpl.chestDoors': 'Chest with doors', 'tpl.chestMix': 'Chest with drawers & doors', 'tpl.rtv': 'TV cabinet', 'tpl.nightstand': 'Nightstand', 'tpl.wallCabinet': 'Wall cabinet', 'tpl.kitchenBase': 'Kitchen base cabinet', 'tpl.kitchenDrawers': 'Kitchen drawers', 'tpl.countertop': 'Countertop', 'tpl.display': 'Display cabinet', 'tpl.tallChest': 'Tall chest', 'tpl.slidingWardrobe': 'Sliding wardrobe', 'tpl.desk': 'Desk', 'tpl.deskDrawers': 'Desk with drawers', 'tpl.bed': 'Bed', 'tpl.sofa': 'Sofa', 'tpl.table': 'Table', 'tpl.chair': 'Chair', 'tpl.flower': 'Flower', 'tpl.wallShelf': 'Wall shelf', 'tpl.lamella': 'Slat wall panel', 'tpl.hallUnit': 'Hallway unit', 'tpl.cargo': 'Cargo pull-out cabinet', 'dec.kwiatek': 'Flower', 'dec.donica': 'Planter', 'dec.telewizor': 'TV', 'dec.mikrofalowka': 'Microwave', 'dec.obraz': 'Painting', 'dec.wazon': 'Vase', 'dec.wazonKwiaty': 'Vase with flowers', 'dec.poduszki': 'Pillow', 'dec.dywan': 'Rug', 'dec.laptop': 'Laptop', 'dec.ksiazka': 'Book', 'dec.ksiazki': 'Book stack', 'dec.lampka': 'Lamp', 'dec.krzeslo': 'Chair', 'dec.lampaSufitowa': 'Ceiling lamp', 'dec.fotelBiurowy': 'Office chair', 'dec.kuchenkaIndukcyjna': 'Induction cooktop', 'dec.zlew': 'Sink', 'dec.lodowka': 'Fridge', 'dec.okap': 'Range hood', 'dec.open': 'Open decorations…', 'dec.hint': 'Choose a decoration to add it to the project.',
    'tpl.title': 'Templates', 'tpl.cat.kitchen': 'Kitchen', 'tpl.cat.case': 'Cabinets & chests', 'tpl.cat.wardrobe': 'Wardrobes & vitrines', 'tpl.cat.shelves': 'Shelves & racks', 'tpl.cat.desk': 'Desks & tables', 'tpl.cat.seating': 'Chairs', 'tpl.cat.bedroom': 'Beds', 'tpl.cat.decor': 'Decor', 'tpl.cat.other': 'Other', 'tpl.open': 'Open templates…', 'tpl.hint': 'Choose a template to add it to the project.', 'empty.hint': 'Add an element from the left panel or pick a template.', 'tpl.search': 'Search templates…', 'tpl.noResults': 'No templates found',
    'room.width': 'Width mm', 'room.height': 'Height mm', 'room.depth': 'Depth mm', 'room.show': 'Show', 'room.wallColor': 'Wall color', 'room.band': 'Tiles (bottom band)', 'room.bandHeight': 'Band height', 'room.bandColor': 'Band color', 'room.baseboard': 'Baseboards', 'room.baseboardHeight': 'Baseboard height', 'room.baseboardColor': 'Baseboard color', 'room.slope': 'Ceiling slope (drop)', 'room.slopeAngle': 'Slope angle', 'plan.title': 'Floor plan (2D)', 'plan.select': 'Select', 'plan.wall': 'Wall', 'plan.label': 'Label', 'plan.undoWall': 'Undo wall', 'plan.undoLabel': 'Undo label', 'plan.clearWalls': 'Clear walls', 'plan.hint': 'Drag openings (doors/windows) along a wall. Wall tool: click points, right-click/Esc finishes. Wheel = zoom, middle button = pan.', 'plan.open': 'Floor plan', 'plan.hint': 'Drag openings (doors/windows) to move them along the wall.', 'room.preset': 'Room preset', 'room.presetTitle': 'Sample rooms', 'room.door': 'Door', 'room.window': 'Window', 'room.garage': 'Garage door', 'room.roofWindow': 'Roof window', 'room.roof': 'Roof', 'room.clearOpenings': 'Clear openings', 'room.openings': 'Openings', 'room.wall': 'Wall', 'room.wall.front': 'Front', 'room.wall.back': 'Back', 'room.wall.left': 'Left', 'room.wall.right': 'Right', 'room.position': 'Position', 'mode.construction': 'Construction', 'mode.furniture': 'Furniture', 'mode.presentation': 'Presentation', 'mode.plan': 'Floor plan', 'tool.move': 'Move', 'tool.resize': 'Resize', 'tool.pencil': 'Pencil', 'tool.pencilHint': 'Drag a rectangle on a surface to draw a new panel', 'sun.title': 'Sun', 'sun.enabled': 'Sun', 'sun.north': 'North (room orientation)', 'sun.n': 'North', 'sun.e': 'East', 'sun.s': 'South', 'sun.w': 'West', 'sun.hour': 'Hour', 'sun.day': 'Date',
    'mon.1': 'January', 'mon.2': 'February', 'mon.3': 'March', 'mon.4': 'April', 'mon.5': 'May', 'mon.6': 'June', 'mon.7': 'July', 'mon.8': 'August', 'mon.9': 'September', 'mon.10': 'October', 'mon.11': 'November', 'mon.12': 'December',
    'hint.controls': '<b>Controls:</b> LMB — select, drag — move, wheel — zoom, RMB — orbit. <b>Ctrl+click</b> — multi-select.',
    'hint.joints': '<b>Joints</b> (confirmat/eccentric) — added at the selected panel, semi-transparent; drag into place.',
    'hint.grain': 'Wood panel — set grain direction in the properties panel.',
    'props.empty': 'Select an element to edit its dimensions and properties.',
    'cmd.placeholder': 'Command / JS — e.g. panel, cabinet, store.state.elements.length',
    'bom.title': 'Parts list (BOM)', 'bom.group': 'Group identical (qty)', 'bom.copy': 'Copy text', 'bom.csv': 'Download CSV', 'bom.print': 'Print',
    'drc.title': 'Design check (DRC)',
    'help.title': 'Help — commands', 'intro.title': 'Welcome to Stolarz 🪚', 'intro.subtitle': 'Design furniture and arrange rooms in 3D.', 'intro.sample': 'Load sample (Kitchen)', 'intro.blank': 'Start blank project', 'intro.controls': '<b>Controls:</b> left-drag = move, right-drag = orbit, wheel = zoom, WASD + space = camera. Command line: <code>panel</code>, <code>szafka</code>, <code>up</code>, <code>help</code>.',
    'projects.title': 'My projects', 'projects.empty': 'Log in to save projects on the server.',
    'auth.login': 'Log in', 'auth.register': 'Register', 'auth.user': 'User', 'auth.pass': 'Password',
    // props
    'p.name': 'Name', 'p.width': 'Width (mm)', 'p.height': 'Height (mm)', 'p.thickness': 'Thickness (mm)', 'p.depth': 'Depth (mm)', 'p.front': 'Front thickness (mm)', 'p.board': 'Board thickness (mm)', 'p.profile': 'Profile thickness (mm)',
    'p.material': 'Material', 'p.grain': 'Grain direction', 'p.grain.h': 'Horizontal', 'p.grain.v': 'Vertical',
    'p.hinges': 'Number of hinges', 'p.hside': 'Hinge side', 'p.hmodel': 'Hinge model', 'p.htype': 'Hinge type', 'p.handle': 'Handle', 'p.left': 'Left', 'p.right': 'Right',
    'p.edge': 'Edge banding', 'p.edge.top': 'top', 'p.edge.bottom': 'bottom', 'p.edge.left': 'left', 'p.edge.right': 'right',
    'p.posX': 'Position X (mm)', 'p.posY': 'Position Y (mm)', 'p.posZ': 'Position Z (mm)',
    'p.rotate': 'Rotate 90°', 'p.delete': 'Delete',
    'p.scope.group': 'whole assembly', 'p.scope.element': 'single element', 'p.scope.hint': '— click the element again to switch', 'p.scopeLabel': 'Selected',
    'p.openDoor': 'Open door', 'p.closeDoor': 'Close door',
    'p.assembly': 'Parametric assembly', 'p.elements': 'Elements', 'p.ungroup': 'Ungroup', 'p.elementParams': 'Element parameters',
    'a.material': 'Material', 'a.width': 'Width (mm)', 'a.height': 'Height (mm)', 'a.depth': 'Depth (mm)', 'a.thickness': 'Thickness (mm)',
    'a.posX': 'Position X (mm)', 'a.posY': 'Position Y (mm)', 'a.posZ': 'Position Z (mm)',
    'a.shelves': 'Shelf count', 'a.drawers': 'Drawers', 'a.drawerThickness': 'Drawer board thickness (mm)', 'a.connTop': 'Top joint', 'a.connBottom': 'Bottom joint', 'a.connRail': 'Side joint (back rail)', 'a.construction': 'Construction (top)',
    'a.sidesCover': 'Sides cover top', 'a.topCovers': 'Top covers sides',
    'a.backType': 'Back type', 'a.back.board': 'Board (like body)', 'a.back.mdf': 'MDF (3 mm)',
    'a.backMount': 'MDF back mounting', 'a.back.rear': 'Fixed at rear', 'a.back.groove': 'In groove',
    'a.doors': 'Doors', 'a.noDoors': 'No doors', 'a.doorMount': 'Door mounting', 'a.door.external': 'External', 'a.door.internal': 'Internal', 'a.hangingRail': 'Hanging rail', 'a.interiorDrawers': 'Interior drawers', 'a.topLight': 'Top light',
    'a.doorOpen': 'Opening direction', 'a.doorOpen.left': 'Left', 'a.doorOpen.right': 'Right',
    'a.deleteAssembly': 'Delete assembly', 'a.detachAssembly': 'Ungroup (manual edit)', 'a.addShelf': 'Shelf', 'a.addDrawer': 'Drawer', 'a.addDoor': 'Doors', 'a.addDivider': 'Divider',
    'c.type': 'Type', 'c.confirmat': 'Confirmat (screw)', 'c.eccentric': 'Eccentric (cam)', 'c.rotate': 'Rotate 90°', 'c.posX': 'Position X (mm)', 'c.posY': 'Position Y (mm)', 'c.posZ': 'Position Z (mm)',
    'c.hint': 'Joint is semi-transparent — drag it into place.',
    // element names
    'n.leftSide': 'Left side', 'n.rightSide': 'Right side', 'n.backMDF': 'Back (MDF)', 'n.back': 'Back', 'n.bottom': 'Bottom', 'n.top': 'Top', 'n.shelf': 'Shelf',
    'n.door': 'Door', 'n.doorLeft': 'Left door', 'n.doorRight': 'Right door', 'n.drawer': 'Drawer', 'n.slidingDoor': 'Sliding door', 'n.hangingRail': 'Hanging rail', 'n.topLight': 'Top light (LED)', 'n.mattress': 'Mattress', 'n.headboard': 'Headboard', 'n.footboard': 'Footboard', 'n.seat': 'Seat', 'n.backrest': 'Backrest', 'n.armrest': 'Armrest', 'n.leg': 'Leg', 'n.frontRail': 'Front rail', 'n.backRail': 'Back rail', 'n.bracket': 'Bracket', 'n.pot': 'Pot', 'n.stem': 'Stem', 'n.flower': 'Flower head', 'n.panel': 'Panel', 'n.frame': 'Frame', 'n.beamTop': 'Top beam', 'n.beamBottom': 'Bottom beam', 'n.slatBack': 'Slat panel backing', 'n.slat': 'Slat', 'n.hook': 'Coat hook', 'n.cushion': 'Seat cushion',
    'n.group': 'Group',
    // BOM
    'bom.empty': 'No elements in the project.', 'bom.qty': 'Qty', 'bom.element': 'Element', 'bom.name': 'Name', 'bom.furniture': 'Furniture / assembly',
    'bom.width': 'W (mm)', 'bom.height': 'H (mm)', 'bom.thickness': 'T (mm)', 'bom.material': 'Material', 'bom.grain': 'Grain', 'bom.edges': 'Edging',
    'bom.fittings': 'Fittings & joints', 'bom.none': 'none', 'bom.pieces': 'pcs',
    'bom.materials': 'Materials', 'bom.type': 'Type', 'bom.wood': 'Wood-look', 'bom.plain': 'Plain', 'bom.boardCount': 'Boards', 'bom.area': 'Area (m²)',
    'bom.titleText': 'Parts list (BOM) — ', 'bom.grainLabel': 'grain', 'bom.edgesLabel': 'edging',
    // DRC
    'drc.ok': 'No issues.', 'drc.overlap': 'Overlap', 'drc.floating': 'Joint outside panel', 'drc.gap': 'Gap', 'drc.doorToWall': 'Door opens toward wall', 'drc.unsupported': 'Unsupported panel (would fall)', 'drc.doorWide': 'Wide door (3 hinges recommended)',
    'raytrace.unsupported': 'Ray tracing needs WebGL 2 and a compatible GPU. It may not work in this browser.',
    // cmd
    'cmd.added': 'Added', 'cmd.template': 'Added template', 'cmd.nothing': 'Nothing selected.', 'cmd.deleted': 'Deleted.',
    'cmd.moved': 'Moved by', 'cmd.resized': 'Resized.', 'cmd.rotated': 'Rotated', 'cmd.grouped': 'Grouped.', 'cmd.cloned': 'Duplicated elements:', 'cmd.floored': 'Moved to floor by', 'cmd.help': 'Opened help.',
    'cmd.error': 'Error', 'cmd.helpHint': 'type "help" for commands',
    // materials
    'mat.color': 'Color', 'mat.plain': 'Plain', 'mat.group.plain': 'Plain', 'mat.group.wood': 'Wood-like', 'mat.group.stone': 'Stone & concrete', 'mat.group.thin': 'Thin boards', 'mat.group.glass': 'Glass & mirror', 'mat.wood': 'Wood', 'mat.thickness': 'Thickness (mm)', 'mat.delete': 'Delete',
    'mat.minOne': 'At least one material must remain.',
    'cut.title': 'Panel cutting', 'cut.btn': 'Cutting', 'cut.board': 'Board', 'cut.kerf': 'Kerf', 'cut.gen': 'Generate', 'cut.boards': 'Boards', 'cut.waste': 'waste', 'cut.empty': 'No panels to cut.', 'cut.csv': 'Download CSV', 'cut.dxf': 'Download DXF', 'price.title': 'Estimate', 'price.materials': 'Boards', 'price.fittings': 'Fittings', 'price.labor': 'Labor', 'price.total': 'Total', 'bom.offer': 'Offer', 'price.direct': 'Direct cost', 'price.margin': 'Margin', 'price.net': 'Net total', 'price.vat': 'VAT', 'price.gross': 'Gross total', 'offer.title': 'Quotation', 'offer.client': 'Client', 'offer.contractor': 'Contractor', 'offer.project': 'Project', 'offer.date': 'Date', 'offer.scope': 'Scope', 'offer.costs': 'Cost summary', 'offer.materials': 'Materials', 'offer.fittings': 'Fittings', 'offer.labor': 'Labor', 'offer.net': 'Net total', 'offer.vat': 'VAT', 'offer.gross': 'Gross total', 'offer.foot': 'Quotation valid for 14 days. Prices in PLN.'
  },
  pl: {
    'app.title': 'Stolarz — projektant mebli',
    'btn.file': 'Plik', 'btn.new': 'Nowy', 'btn.open': 'Otwórz', 'btn.save': 'Zapisz', 'btn.restoreDraft': 'Przywróć szkic', 'btn.download': 'Pobierz', 'btn.import': 'Wgraj', 'btn.fbx': 'Eksport FBX',
    'btn.undo': '↶ Cofnij', 'btn.redo': '↷ Ponów',
    'axis': 'Ruch', 'axis.free': 'Swobodnie', 'axis.dominant': 'Auto',
    'axis.desc.free': 'dowolny kierunek', 'axis.desc.dominant': 'oś dominująca', 'axis.desc.x': 'tylko wzdłuż X', 'axis.desc.y': 'tylko pion (Y)', 'axis.desc.z': 'tylko wzdłuż Z',
    'grid': 'Siatka', 'view': 'Widok', 'view.persp': 'Persp', 'grid.off': 'Wył', 'grid.sub.off': 'bez siatki', 'grid.sub.01': 'bardzo drobna', 'grid.sub.1': 'domyślna', 'grid.sub.10': '10 mm', 'grid.sub.100': '100 mm', 'view.quad': '4 widoki', 'view.top': 'Góra', 'view.front': 'Przód', 'view.side': 'Bok', 'view.desc.persp': 'widok perspektywiczny', 'view.desc.quad': 'góra, bok, przód, persp', 'view.desc.top': 'rzut z góry', 'view.desc.front': 'rzut z przodu', 'view.desc.side': 'rzut z boku', 'view.iso': 'Izo', 'view.desc.iso': 'rzut izometryczny', 'collision.resist': 'Kolizje', 'snap.enabled': 'Przyciąganie do krawędzi', 'snap.short': 'Krawędzie', 'layer.all': 'Wszystko', 'layer.panels': 'Płyty', 'layer.joints': 'Złącza', 'layer.desc.all': 'płyty i złącza', 'layer.desc.panels': 'tylko płyty', 'layer.desc.joints': 'tylko łączniki', 'ray.fast': 'Ray: szybko', 'ray.smooth': 'Ray: wygładzone', 'ray.best': 'Ray: najlepsza', 'render.normal': 'Normalny', 'render.photo': 'Foto', 'render.raytracing': '--- Raytracing ---', 'render.rayFast': 'szybki', 'render.raySmooth': 'wygładzony', 'render.rayBest': 'dokładny', 'render.rayFastDenoise': 'szybki +', 'render.raySmoothDenoise': 'wygładzony +', 'render.rayBestDenoise': 'dokładny +', 'render.title': 'Tryb renderowania', 'render.desc.normal': 'szybki podgląd', 'render.desc.photo': 'PBR, SSAO, HDRI', 'render.sub.spp': '1 spp', 'render.sub.sppd': '1 spp + odszumianie', 'render.sub.spp3': '3 spp', 'render.sub.spp3d': '3 spp + odszumianie', 'render.sub.spp6': '6 spp', 'render.sub.spp6d': '6 spp + odszumianie',
    'btn.bom': '📋 Lista elementów', 'btn.drc': '🔍 Kontrola', 'btn.help': 'Pomoc',
    'btn.xray': '👁 X-ray', 'btn.edges': '▦ Krawędzie', 'btn.photo': 'Foto', 'btn.raytrace': '✨ Raytrace', 'btn.view': 'Widok', 'cmd.toggle': 'Linia komend',
    'user.loggedOut': 'niezalogowany', 'btn.login': 'Zaloguj', 'btn.register': 'Rejestracja', 'btn.logout': 'Wyloguj',
    'project.name': 'Nowy projekt',
    'sec.elements': 'Elementy', 'sec.hardware': 'Okucia i połączenia', 'sec.materials': 'Materiały', 'sec.templates': 'Szablony', 'sec.decorations': 'Dekoracje', 'sec.room': 'Pomieszczenie', 'sec.controls': 'Sterowanie',
    'el.panel': 'Płyta', 'el.door': 'Drzwi', 'el.drawer': 'Szuflada', 'el.frame': 'Rama',
    'btn.group': 'Grupuj zaznaczone', 'btn.selectAll': 'Zaznacz wszystko', 'btn.connect': 'Połącz', 'connect.type': 'Typ łączenia', 'connect.points': 'Punktów na styk', 'connect.cancel': 'Anuluj',
    'hw.confirmat': 'Konfirmat', 'hw.eccentric': 'Mimośród', 'hw.hinge': 'Zawias', 'hw.suspension': 'Zawieszenie',
    'btn.addMaterial': '+ Nowy materiał',
    'tpl.cabinet': 'Szafka', 'tpl.wardrobe': 'Szafa', 'tpl.shelf': 'Regał', 'tpl.chest': 'Komoda', 'tpl.chestDoors': 'Komoda z drzwiami', 'tpl.chestMix': 'Komoda z szufladami i drzwiami', 'tpl.rtv': 'RTV / szafka pod TV', 'tpl.nightstand': 'Szafka nocna', 'tpl.wallCabinet': 'Szafka wisząca', 'tpl.kitchenBase': 'Szafka kuchenna', 'tpl.kitchenDrawers': 'Szuflady kuchenne', 'tpl.countertop': 'Blat', 'tpl.display': 'Witryna', 'tpl.tallChest': 'Słupek (komoda wysoka)', 'tpl.slidingWardrobe': 'Szafa przesuwna', 'tpl.desk': 'Biurko', 'tpl.deskDrawers': 'Biurko z szufladami', 'tpl.bed': 'Łóżko', 'tpl.sofa': 'Sofa', 'tpl.table': 'Stół', 'tpl.chair': 'Krzesło', 'tpl.flower': 'Kwiatek', 'tpl.wallShelf': 'Półka wisząca', 'tpl.lamella': 'Lamele (panel ścienny)', 'tpl.hallUnit': 'Szafka do przedpokoju', 'tpl.cargo': 'Szafka cargo (wysuwana)', 'dec.kwiatek': 'Kwiatek', 'dec.donica': 'Donica', 'dec.telewizor': 'Telewizor', 'dec.mikrofalowka': 'Kuchenka mikrofalowa', 'dec.obraz': 'Obraz', 'dec.wazon': 'Wazon', 'dec.wazonKwiaty': 'Wazon z kwiatami', 'dec.poduszki': 'Poduszki', 'dec.dywan': 'Dywan', 'dec.laptop': 'Laptop', 'dec.ksiazka': 'Książka', 'dec.ksiazki': 'Zestaw książek', 'dec.lampka': 'Lampka', 'dec.krzeslo': 'Krzesło', 'dec.lampaSufitowa': 'Lampa sufitowa', 'dec.fotelBiurowy': 'Fotel biurowy', 'dec.kuchenkaIndukcyjna': 'Kuchenka indukcyjna', 'dec.zlew': 'Zlew', 'dec.lodowka': 'Lodówka', 'dec.okap': 'Okap (wyciąg)', 'dec.open': 'Otwórz dekoracje…', 'dec.hint': 'Wybierz dekorację, aby dodać ją do projektu.',
    'tpl.title': 'Szablony', 'tpl.cat.kitchen': 'Kuchnia', 'tpl.cat.case': 'Szafki i komody', 'tpl.cat.wardrobe': 'Szafy i witryny', 'tpl.cat.shelves': 'Regały i półki', 'tpl.cat.desk': 'Biurka i stoły', 'tpl.cat.seating': 'Krzesła', 'tpl.cat.bedroom': 'Łóżka', 'tpl.cat.decor': 'Dekoracje', 'tpl.cat.other': 'Inne', 'tpl.open': 'Otwórz szablony…', 'tpl.hint': 'Wybierz szablon, aby dodać go do projektu.', 'empty.hint': 'Dodaj element z lewego panelu lub wybierz szablon.', 'tpl.search': 'Szukaj szablonu…', 'tpl.noResults': 'Brak pasujących szablonów',
    'room.width': 'Szer. mm', 'room.height': 'Wys. mm', 'room.depth': 'Głęb. mm', 'room.show': 'Pokaż', 'room.wallColor': 'Kolor ścian', 'room.band': 'Płytki (pas na dole)', 'room.bandHeight': 'Wysokość pasa', 'room.bandColor': 'Kolor pasa', 'room.baseboard': 'Listwy przypodłogowe', 'room.baseboardHeight': 'Wysokość listwy', 'room.baseboardColor': 'Kolor listwy', 'room.slope': 'Skos sufitu (spadek)', 'room.slopeAngle': 'Kąt skosu', 'plan.title': 'Rzut pomieszczenia (2D)', 'plan.select': 'Zaznacz', 'plan.wall': 'Ściana', 'plan.label': 'Nazwa', 'plan.undoWall': 'Cofnij ścianę', 'plan.undoLabel': 'Cofnij nazwę', 'plan.clearWalls': 'Wyczyść ściany', 'plan.hint': 'Przeciągnij otwory (drzwi/okna) wzdłuż ściany. Narzędzie Ściana: klikaj punkty, PPM/Esc kończy. Kółko = zoom, środkowy przycisk = przesuń.', 'plan.open': 'Rzut 2D', 'plan.hint': 'Przeciągnij otwory (drzwi/okna), aby je przesunąć wzdłuż ściany.', 'room.preset': 'Przykładowe pomieszczenie', 'room.presetTitle': 'Przykładowe pomieszczenia', 'room.door': 'Drzwi', 'room.window': 'Okno', 'room.garage': 'Brama garażowa', 'room.roofWindow': 'Okno dachowe', 'room.roof': 'Dach', 'room.clearOpenings': 'Wyczyść otwory', 'room.openings': 'Otwory', 'room.wall': 'Ściana', 'room.wall.front': 'Przód', 'room.wall.back': 'Tył', 'room.wall.left': 'Lewa', 'room.wall.right': 'Prawa', 'room.position': 'Pozycja', 'mode.construction': 'Konstrukcja', 'mode.furniture': 'Ustawianie', 'mode.presentation': 'Prezentacja', 'mode.plan': 'Rzut', 'tool.move': 'Przesuń', 'tool.resize': 'Rozciągnij', 'tool.pencil': 'Ołówek', 'tool.pencilHint': 'Przeciągnij prostokąt po powierzchni, aby narysować nową płytę', 'sun.title': 'Słońce', 'sun.enabled': 'Słońce', 'sun.north': 'Północ (orientacja pokoju)', 'sun.n': 'Północ', 'sun.e': 'Wschód', 'sun.s': 'Południe', 'sun.w': 'Zachód', 'sun.hour': 'Godzina', 'sun.day': 'Data',
    'mon.1': 'Styczeń', 'mon.2': 'Luty', 'mon.3': 'Marzec', 'mon.4': 'Kwiecień', 'mon.5': 'Maj', 'mon.6': 'Czerwiec', 'mon.7': 'Lipiec', 'mon.8': 'Sierpień', 'mon.9': 'Wrzesień', 'mon.10': 'Październik', 'mon.11': 'Listopad', 'mon.12': 'Grudzień',
    'hint.controls': '<b>Sterowanie:</b> LPM — zaznacz, przeciągnij — przesuń, kółko — zoom, PPM — obrót. <b>Ctrl+klik</b> — zaznaczanie wielu elementów.',
    'hint.joints': '<b>Łączenia</b> (konfirmat/mimośród) — dodawane w miejscu zaznaczonej płyty, półprzezroczyste, przeciągnij na miejsce.',
    'hint.grain': 'Płyta drewnopodobna — ustaw kierunek usłojenia w panelu właściwości.',
    'props.empty': 'Zaznacz element, aby edytować jego wymiary i właściwości.',
    'cmd.placeholder': 'Komenda / JS — np. panel, szafka, store.state.elements.length',
    'bom.title': 'Lista elementów (BOM)', 'bom.group': 'Grupuj identyczne (ilość)', 'bom.copy': 'Kopiuj tekst', 'bom.csv': 'Pobierz CSV', 'bom.print': 'Drukuj',
    'drc.title': 'Kontrola projektu (DRC)',
    'help.title': 'Pomoc — komendy', 'intro.title': 'Witaj w Stolarzu 🪚', 'intro.subtitle': 'Projektuj meble i aranżuj pomieszczenia w 3D.', 'intro.sample': 'Wczytaj przykład (Kuchnia)', 'intro.blank': 'Zacznij pusty projekt', 'intro.controls': '<b>Sterowanie:</b> LPM przeciągnij = przesuń, PPM = obrót, kółko = zoom, WASD + spacja = kamera. Linia komend: <code>panel</code>, <code>szafka</code>, <code>up</code>, <code>help</code>.',
    'projects.title': 'Moje projekty', 'projects.empty': 'Zaloguj się, aby zapisywać projekty na serwerze.',
    'auth.login': 'Logowanie', 'auth.register': 'Rejestracja', 'auth.user': 'Użytkownik', 'auth.pass': 'Hasło',
    'p.name': 'Nazwa', 'p.width': 'Szerokość (mm)', 'p.height': 'Wysokość (mm)', 'p.thickness': 'Grubość (mm)', 'p.depth': 'Głębokość (mm)', 'p.front': 'Gr. frontu (mm)', 'p.board': 'Grubość płyty (mm)', 'p.profile': 'Gr. profilu (mm)',
    'p.material': 'Materiał', 'p.grain': 'Kierunek usłojenia', 'p.grain.h': 'Poziomo', 'p.grain.v': 'Pionowo',
    'p.hinges': 'Liczba zawiasów', 'p.hside': 'Strona zawiasów', 'p.hmodel': 'Model zawiasu', 'p.htype': 'Typ zawiasu', 'p.handle': 'Uchwyt', 'p.left': 'Lewa', 'p.right': 'Prawa',
    'p.edge': 'Okleinowanie (obrzeże)', 'p.edge.top': 'góra', 'p.edge.bottom': 'dół', 'p.edge.left': 'lewy', 'p.edge.right': 'prawy',
    'p.posX': 'Pozycja X (mm)', 'p.posY': 'Pozycja Y (mm)', 'p.posZ': 'Pozycja Z (mm)',
    'p.rotate': 'Obrót o 90°', 'p.delete': 'Usuń',
    'p.scope.group': 'cały zestaw', 'p.scope.element': 'pojedynczy element', 'p.scope.hint': '— kliknij element ponownie, aby przełączyć', 'p.scopeLabel': 'Zaznaczono',
    'p.openDoor': 'Otwórz drzwi', 'p.closeDoor': 'Zamknij drzwi',
    'p.assembly': 'Zestaw parametryczny', 'p.elements': 'Elementy', 'p.ungroup': 'Rozgrupuj', 'p.elementParams': 'Parametry elementu',
    'a.material': 'Materiał', 'a.width': 'Szerokość (mm)', 'a.height': 'Wysokość (mm)', 'a.depth': 'Głębokość (mm)', 'a.thickness': 'Grubość (mm)',
    'a.posX': 'Pozycja X (mm)', 'a.posY': 'Pozycja Y (mm)', 'a.posZ': 'Pozycja Z (mm)',
    'a.shelves': 'Liczba półek', 'a.drawers': 'Liczba szuflad', 'a.drawerThickness': 'Grubość płyty szuflad (mm)', 'a.connTop': 'Łączenie góra', 'a.connBottom': 'Łączenie dół', 'a.connRail': 'Łączenie bok (listwa tylna)', 'a.construction': 'Konstrukcja (wieniec)',
    'a.sidesCover': 'Boki obejmują wieniec', 'a.topCovers': 'Wieniec obejmuje boki',
    'a.backType': 'Typ pleców', 'a.back.board': 'Płyta (jak korpus)', 'a.back.mdf': 'MDF (3 mm)',
    'a.backMount': 'Montaż pleców MDF', 'a.back.rear': 'Nabijana z tyłu', 'a.back.groove': 'We frez (rowek)',
    'a.doors': 'Drzwi', 'a.noDoors': 'Bez drzwi', 'a.doorMount': 'Montaż drzwi', 'a.door.external': 'Zewnętrzny', 'a.door.internal': 'Wewnętrzny', 'a.hangingRail': 'Drążek na ubrania', 'a.interiorDrawers': 'Szuflady wewnętrzne', 'a.topLight': 'Oświetlenie góra',
    'a.doorOpen': 'Kierunek otwierania', 'a.doorOpen.left': 'Lewy', 'a.doorOpen.right': 'Prawy',
    'a.deleteAssembly': 'Usuń cały zestaw', 'a.detachAssembly': 'Rozgrupuj (ręczna edycja)', 'a.addShelf': 'Półka', 'a.addDrawer': 'Szuflady', 'a.addDoor': 'Drzwi', 'a.addDivider': 'Przegroda',
    'c.type': 'Typ', 'c.confirmat': 'Konfirmat (wkręt)', 'c.eccentric': 'Mimośród (mimośrodowy)', 'c.rotate': 'Obrót o 90°', 'c.posX': 'Pozycja X (mm)', 'c.posY': 'Pozycja Y (mm)', 'c.posZ': 'Pozycja Z (mm)',
    'c.hint': 'Łączenie jest półprzezroczyste — przeciągnij je na właściwe miejsce.',
    'n.leftSide': 'Bok lewy', 'n.rightSide': 'Bok prawy', 'n.backMDF': 'Tył (MDF)', 'n.back': 'Tył', 'n.bottom': 'Dno', 'n.top': 'Wierzch', 'n.shelf': 'Półka',
    'n.door': 'Drzwi', 'n.doorLeft': 'Drzwi lewe', 'n.doorRight': 'Drzwi prawe', 'n.drawer': 'Szuflada', 'n.slidingDoor': 'Drzwi przesuwne', 'n.hangingRail': 'Drążek na ubrania', 'n.topLight': 'Oświetlenie góra (LED)', 'n.mattress': 'Materac', 'n.headboard': 'Zagłówek', 'n.footboard': 'Podnóżek', 'n.seat': 'Siedzisko', 'n.backrest': 'Oparcie', 'n.armrest': 'Podłokietnik', 'n.leg': 'Noga', 'n.frontRail': 'Belka przednia', 'n.backRail': 'Belka tylna', 'n.bracket': 'Wspornik', 'n.pot': 'Doniczka', 'n.stem': 'Łodyga', 'n.flower': 'Kwiat', 'n.panel': 'Płyta', 'n.frame': 'Rama', 'n.beamTop': 'Belka górna', 'n.beamBottom': 'Belka dolna', 'n.slatBack': 'Podkład panelu lamele', 'n.slat': 'Listwa', 'n.hook': 'Haczyk', 'n.cushion': 'Poduszka siedziska',
    'n.group': 'Grupa',
    'bom.empty': 'Brak elementów w projekcie.', 'bom.qty': 'Ilość', 'bom.element': 'Element', 'bom.name': 'Nazwa', 'bom.furniture': 'Mebel / zestaw',
    'bom.width': 'Szer. (mm)', 'bom.height': 'Wys. (mm)', 'bom.thickness': 'Grub. (mm)', 'bom.material': 'Materiał', 'bom.grain': 'Usłojenie', 'bom.edges': 'Okleinowanie',
    'bom.fittings': 'Okucia i połączenia', 'bom.none': 'brak', 'bom.pieces': 'szt.',
    'bom.materials': 'Materiały', 'bom.type': 'Typ', 'bom.wood': 'Drewnopodobna', 'bom.plain': 'Jednobarwna', 'bom.boardCount': 'Liczba płyt', 'bom.area': 'Powierzchnia (m²)',
    'bom.titleText': 'Lista elementów (BOM) — ', 'bom.grainLabel': 'usłojenie', 'bom.edgesLabel': 'okleina',
    'drc.ok': 'Brak problemów.', 'drc.overlap': 'Nakładanie się', 'drc.floating': 'Łączenie poza płytą', 'drc.gap': 'Szczelina', 'drc.doorToWall': 'Drzwi otwierają się w stronę ściany', 'drc.unsupported': 'Niepodparta płyta (spadłaby)', 'drc.doorWide': 'Szerokie drzwi (zalecane 3 zawiasy)',
    'raytrace.unsupported': 'Ray tracing wymaga WebGL 2 i kompatybilnej karty graficznej. Może nie działać w tej przeglądarce.',
    'cmd.added': 'Dodano', 'cmd.template': 'Dodano szablon', 'cmd.nothing': 'Nic nie zaznaczono.', 'cmd.deleted': 'Usunięto.',
    'cmd.moved': 'Przesunięto o', 'cmd.resized': 'Zmieniono wymiary.', 'cmd.rotated': 'Obrócono', 'cmd.grouped': 'Zgrupowano.', 'cmd.cloned': 'Zduplikowano elementów:', 'cmd.floored': 'Ustawiono na podłodze, przesunięto o', 'cmd.help': 'Otwarto pomoc.',
    'cmd.error': 'Błąd', 'cmd.helpHint': 'wpisz "help" aby zobaczyć komendy',
    'mat.color': 'Kolor', 'mat.plain': 'Jednolita', 'mat.group.plain': 'Gładkie', 'mat.group.wood': 'Drewnopodobne', 'mat.group.stone': 'Kamień i beton', 'mat.group.thin': 'Cienkie płyty', 'mat.group.glass': 'Szkło i lustro', 'mat.wood': 'Drewno', 'mat.thickness': 'Grubość (mm)', 'mat.delete': 'Usuń',
    'mat.minOne': 'Musi zostać co najmniej jeden materiał.',
    'cut.title': 'Rozkrój płyt', 'cut.btn': 'Rozkrój', 'cut.board': 'Płyta', 'cut.kerf': 'Rzaz', 'cut.gen': 'Generuj', 'cut.boards': 'Płyty', 'cut.waste': 'odpad', 'cut.empty': 'Brak płyt do rozkroju.', 'cut.csv': 'Pobierz CSV', 'cut.dxf': 'Pobierz DXF', 'price.title': 'Wycena', 'price.materials': 'Płyty', 'price.fittings': 'Okucia', 'price.labor': 'Robocizna', 'price.total': 'Razem', 'bom.offer': 'Oferta', 'price.direct': 'Koszt bezpośredni', 'price.margin': 'Marża', 'price.net': 'Netto', 'price.vat': 'VAT', 'price.gross': 'Brutto', 'offer.title': 'Oferta', 'offer.client': 'Klient', 'offer.contractor': 'Wykonawca', 'offer.project': 'Projekt', 'offer.date': 'Data', 'offer.scope': 'Zakres', 'offer.costs': 'Podsumowanie kosztów', 'offer.materials': 'Materiały', 'offer.fittings': 'Okucia', 'offer.labor': 'Robocizna', 'offer.net': 'Razem netto', 'offer.vat': 'VAT', 'offer.gross': 'Razem brutto', 'offer.foot': 'Oferta ważna 14 dni. Ceny w PLN.'
  }
};

let lang = (typeof localStorage !== 'undefined' && localStorage.getItem('stolarz_lang')) || 'pl';

export function t(key) {
  return (STRINGS[lang] && STRINGS[lang][key]) || (STRINGS.en[key] || key);
}
export function setLang(l) {
  lang = l;
  if (typeof localStorage !== 'undefined') localStorage.setItem('stolarz_lang', l);
}
export function getLang() { return lang; }

export function applyI18n() {
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.getAttribute('data-i18n')); });
  document.querySelectorAll('[data-i18n-html]').forEach((el) => { el.innerHTML = t(el.getAttribute('data-i18n-html')); });
  document.querySelectorAll('[data-i18n-ph]').forEach((el) => { el.setAttribute('placeholder', t(el.getAttribute('data-i18n-ph'))); });
  document.querySelectorAll('[data-i18n-title]').forEach((el) => { el.title = t(el.getAttribute('data-i18n-title')); });
  document.title = t('app.title');
}
