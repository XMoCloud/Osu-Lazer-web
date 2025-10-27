
    // load beatmap from local
    localforage.getItem("beatmapfilelist", function(err, names){
        if (!err && names && typeof names.length !== undefined) {
            names = names.filter(function(t){return t;});
            console.log("local beatmap list:", names);
            document.getElementById('bm-total-counter').innerText = names.length;
            var tempbox = [];
            for (let i=0; i<names.length; ++i) {
                let box = document.createElement("div");
                box.className = "beatmapbox";
                pBeatmapList.insertBefore(box, pDragbox);
                tempbox.push(box);
            }
            var loadingCounter = document.getElementById('bm-loaded-counter');
            var loadingn = 0;
            beatmapFileList = beatmapFileList.concat(names);
            for (let i=0; i<names.length; ++i) {
                // load blobs of these beatmaps
                localforage.getItem(names[i], function(err, blob){
                    if (!err && blob) {
                        let fs = new zip.fs.FS();
                        fs.filename = names[i];
                        fs.root.importBlob(blob,
                            function(){
                                addbeatmap(fs, function(box){
                                    pBeatmapList.replaceChild(box, tempbox[i]);
                                    pDragboxHint.innerText = pDragboxHint.defaultHint;
                                });
                                loadingCounter.innerText = ++loadingn;
                            },
                            function(err) {
                                pDragboxHint.innerText = pDragboxHint.nonValidHint;
                            }
                        );
                    }
                    else {
                        console.error("error while loading beatmap:", names[i], err);
                    }
                });
            }
        } else {
            if (!names)
                console.log("no local beatmap list found.");
            else
                console.error("error while loading beatmap list:", err, names);
        }
    });


    
    function addbeatmap(osz,f) {
        // Verify that this has all the pieces we need
        var map = new BeatmapController();
        map.osu = new Osu(osz.root);
        map.filename = osz.filename;
        console.log("adding beatmap filename:", osz.filename)

        // ask sayobot of star ratings of beatmaps immediately when decoded
        map.osu.ondecoded = function() {
            map.osu.filterTracks();
            map.osu.sortTracks();
            map.osu.requestStar();
            map.osuReady = true;
            if (!_.some(map.osu.tracks, function(t) { return t.general.Mode === 0; })) {
                pDragboxHint.innerText = pDragboxHint.modeErrHint;
                return;
            }
            // add the beatmap to page & restore drag box
            let pBeatmapBox = map.createBeatmapBox();
            f(pBeatmapBox);
            // save the beatmap locally TODO
            if (!beatmapFileList.includes(map.filename)) {
                beatmapFileList.push(map.filename);
                localforage.setItem("beatmapfilelist", beatmapFileList, function(err, val){
                    if (!err) {
                        console.log("local beatmap list set to", val);
                    }
                    else {
                        console.error("Error while saving beatmap list");
                    }
                });
            }
        };
        map.osu.onerror = function(error) {
            console.error("osu load error");
        };
        map.osu.load();
    }







    
    BeatmapController.prototype.createBeatmapBox = function(){
        let map = this;
        // Build a fragment that contains the beatmap item and its difficulty group
        const frag = document.createDocumentFragment();

        // beatmap item (uses new CSS classes)
        const item = document.createElement('div');
        item.className = 'beatmapItem';

        const itemBg = document.createElement('div');
        itemBg.className = 'beatmapItemBg';

        const content = document.createElement('div');
        content.className = 'beatmapContent';
        const songTitle = document.createElement('div');
        songTitle.className = 'songTitle';
        const artistName = document.createElement('div');
        artistName.className = 'artistName';
        content.appendChild(songTitle);
        content.appendChild(artistName);

        item.appendChild(itemBg);
        item.appendChild(content);

        // difficulty group (hidden by default, can be populated later)
        const diffGroup = document.createElement('div');
        diffGroup.className = 'difficultyGroup';

        // Set title/artist
        var title = map.osu.tracks[0].metadata.Title;
        var artist = map.osu.tracks[0].metadata.Artist;
        var creator = map.osu.tracks[0].metadata.Creator || '';
        songTitle.innerText = title || '(unknown)';
        artistName.innerText = (artist || '') + (creator ? ' / ' + creator : '');

        // set cover as background (use getCoverSrc to obtain blob URL)
        const tmpImg = document.createElement('img');
        tmpImg.alt = 'cover';
        map.osu.getCoverSrc(tmpImg);
        tmpImg.onload = function() {
            try {
                const url = tmpImg.src;
                itemBg.style.backgroundImage = 'url("' + url + '")';
                itemBg.style.backgroundSize = 'cover';
                itemBg.style.backgroundPosition = 'center';
            } catch(e) { console.warn(e); }
        };

        // Create difficulty boxes from available tracks
        map.osu.tracks.forEach(function(t) {
            const dbox = document.createElement('div');
            dbox.className = 'difficultyBox';
            const dname = document.createElement('span');
            dname.className = 'difficultyName';
            dname.textContent = t.metadata.Version || 'Unknown';
            dbox.appendChild(dname);
            diffGroup.appendChild(dbox);
        });

        // When the user clicks the beatmap item: set the page background and play the first audio track
        item.addEventListener('click', function() {
            // set page background if available
            if (pPageBackground && tmpImg && tmpImg.src) {
                pPageBackground.style.backgroundImage = 'url("' + tmpImg.src + '")';
                pPageBackground.style.backgroundSize = 'cover';
                pPageBackground.style.backgroundPosition = 'center';
            }
            // find mp3 entry in zip and register for playback
            try {
                const audioFilename = map.osu.tracks[0].general.AudioFilename;
                const audioEntry = map.osu.zip.getChildByName(audioFilename);
                if (audioEntry) {
                    audioEntry.getBlob('audio/mpeg', function(blob) {
                        const url = URL.createObjectURL(blob);
                        // register with intro.js playlist
                        if (window.registerImportedTrack) {
                            const idx = window.registerImportedTrack({ src: url, artist: artist, title: title });
                            // immediately play it
                            if (typeof idx === 'number' && window.playTrackByIndex) {
                                window.playTrackByIndex(idx);
                            }
                        } else {
                            // fallback: set main audio element directly
                            try { document.getElementById('bgm').src = url; document.getElementById('bgm').play(); } catch(e){}
                        }
                    });
                } else {
                    console.warn('audio entry not found for', audioFilename);
                }
            } catch(e) { console.warn(e); }
        });

        // append in order: item then difficulty group
        frag.appendChild(item);
        frag.appendChild(diffGroup);
        return frag;
    }


    // web page elements (be robust: allow embedding into index.html or standalone page)
    var pDragbox = document.getElementById("beatmap-dragbox");
    var pDragboxInner = document.getElementById("beatmap-dragbox-inner");
    var pDragboxHint = document.getElementById("beatmap-dragbox-hint");
    var pBeatmapList = document.getElementById("beatmap-list") || document.querySelector('.beatmapListContainer');
    // page background element (optional)
    var pPageBackground = document.querySelector('.pageBackground');
    if (pDragboxHint) {
        pDragboxHint.defaultHint = window.i18n_dragdrophint || "Drag and drop a beatmap (.osz) file here";
        pDragboxHint.modeErrHint = "Only supports osu! (std) mode beatmaps. Drop another file.";
        pDragboxHint.nonValidHint = "Not a valid osz file. Drop another file.";
        pDragboxHint.noTransferHint = "Not receiving any file. Please retry.";
        pDragboxHint.nonOszHint = "Not an osz file. Drop another file.";
        pDragboxHint.loadingHint = "loading...";
    }
    var pGameArea = document.getElementById("game-area");
    var pMainPage = document.getElementById("main-page");
    var pNav = document.getElementById("main-nav");
    var beatmapFileList = [];



    var handleDragDrop = function(e) {
        e.stopPropagation();
        e.preventDefault();
        pDragboxHint.innerText = pDragboxHint.loadingHint;
        for (let i=0; i<e.dataTransfer.files.length; ++i) {
            let raw_file = e.dataTransfer.files[i];
            console.log("importing file", raw_file.name);
            if (!raw_file) {
                pDragboxHint.innerText = pDragboxHint.noTransferHint;
                return;
            }
            // check suffix name
            if (raw_file.name.indexOf(".osz") === raw_file.name.length - 4) {
                let fs = new zip.fs.FS();
                fs.filename = raw_file.name;
                localforage.setItem(raw_file.name, raw_file, function(err,val) {
                    if (err) {
                        console.error("Error while saving beatmap", fs.filename);
                    }
                })
                console.log(fs);
                fs.root.importBlob(raw_file,
                    function(){
                        addbeatmap(fs, function(box){
                            pBeatmapList.insertBefore(box, pDragbox);
                            pDragboxHint.innerText = pDragboxHint.defaultHint;
                        })
                    },
                    function(err) {
                        pDragboxHint.innerText = pDragboxHint.nonValidHint;
                    });
            } else {
                pDragboxHint.innerText = pDragboxHint.nonOszHint;
            }
        }
    }
    if (pDragbox) pDragbox.ondrop = handleDragDrop;

    // Public import function: accept a FileList or array of Files and import them
    window.importFiles = function(fileList) {
        if (!fileList || fileList.length === 0) return;
        if (pDragboxHint) pDragboxHint.innerText = pDragboxHint.loadingHint;
        for (let i=0; i<fileList.length; ++i) {
            let raw_file = fileList[i];
            console.log("importing file", raw_file.name);
            if (!raw_file) {
                if (pDragboxHint) pDragboxHint.innerText = pDragboxHint.noTransferHint;
                return;
            }
            if (raw_file.name.toLowerCase().endsWith('.osz')) {
                let fs = new zip.fs.FS();
                fs.filename = raw_file.name;
                // persist the original osz for offline reloads
                try { localforage.setItem(raw_file.name, raw_file); } catch(e) { console.warn(e); }
                fs.root.importBlob(raw_file,
                    function(){
                        addbeatmap(fs, function(box){
                            // insert into beatmap list container (before dragbox if present)
                            if (pBeatmapList) {
                                if (pDragbox) pBeatmapList.insertBefore(box, pDragbox);
                                else pBeatmapList.appendChild(box);
                            }
                            if (pDragboxHint) pDragboxHint.innerText = pDragboxHint.defaultHint;
                        });
                    },
                    function(err){ if (pDragboxHint) pDragboxHint.innerText = pDragboxHint.nonValidHint; }
                );
            } else {
                if (pDragboxHint) pDragboxHint.innerText = pDragboxHint.nonOszHint;
            }
        }
    };

    if (pDragbox) {
        window.addEventListener('dragover', function(e){(e||event).preventDefault()}, false);
        window.addEventListener('drop', function(e){(e||event).preventDefault()}, false);
    }
