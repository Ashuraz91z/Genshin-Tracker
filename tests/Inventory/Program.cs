using System;
using System.Threading.Tasks;
using InventoryKamera;

var inventory = new Inventory();
Parallel.For(0, 20000, i => { inventory.Add(new Artifact()); inventory.Add(new Weapon()); });
if (inventory.Artifacts.Count != 20000 || inventory.Weapons.Count != 20000)
    throw new Exception("Concurrent OCR results were lost.");
var assembly = typeof(Inventory).Assembly;
foreach (string name in new[] { "InventoryKamera.MainForm.resources", "InventoryKamera.ui.ExecutablesForm.resources", "InventoryKamera.Properties.Resources.resources" })
    if (Array.IndexOf(assembly.GetManifestResourceNames(), name) < 0) throw new Exception("Missing WinForms resource: " + name);
Console.WriteLine("Concurrent inventory retained 40,000 results; all three required WinForms resources are embedded.");

var fallback = ExportDirectory.Resolve(null);
if (!System.IO.Path.IsPathRooted(fallback) || fallback != ExportDirectory.Resolve("   "))
    throw new Exception("Empty export paths must use an absolute default.");
var temp = System.IO.Path.Combine(System.IO.Path.GetTempPath(), "kamera-export-" + Guid.NewGuid());
try
{
    if (ExportDirectory.Prepare("  " + temp + "  ") != temp || !System.IO.Directory.Exists(temp))
        throw new Exception("Export directory was not created.");
    var file = System.IO.Path.Combine(temp, "file");
    System.IO.File.WriteAllText(file, "test");
    try { ExportDirectory.Prepare(file); throw new Exception("A file was accepted as an export directory."); }
    catch (System.IO.IOException) { }
    try { ExportDirectory.Prepare("invalid\0path"); throw new Exception("Invalid export path was accepted."); }
    catch (ArgumentException) { }
}
finally { if (System.IO.Directory.Exists(temp)) System.IO.Directory.Delete(temp, true); }
Console.WriteLine("Export paths: empty default, whitespace, directory creation and invalid paths verified.");

var reportType=assembly.GetType("InventoryKamera.ScanReport",true);
var nonPublic=System.Reflection.BindingFlags.NonPublic|System.Reflection.BindingFlags.Static;
var reset=reportType.GetMethod("Reset",nonPublic);
var progress=reportType.GetMethod("Progress",nonPublic);
reset.Invoke(null,null);
for(int i=0;i<550;i++) progress.Invoke(null,new object[]{"Étape "+i});
var events=reportType.GetField("Events",nonPublic).GetValue(null);
if((int)events.GetType().GetProperty("Count").GetValue(events)!=500)throw new Exception("Progress history must remain bounded.");
if((bool)reportType.GetProperty("HasErrors",nonPublic).GetValue(null))throw new Exception("Progress messages must not mark valid scans as failed.");
reset.Invoke(null,null);
if((int)events.GetType().GetProperty("Count").GetValue(events)!=0)throw new Exception("Previous scan events leaked into a new report.");
Console.WriteLine("Scan journal: bounded progress, error separation and reset verified.");

var receipt=Newtonsoft.Json.Linq.JObject.Parse("{\"counts\":{\"characters\":0,\"weapons\":12},\"applied\":{\"characters\":\"empty_scan\",\"weapons\":\"preserved_previous\"}}");
var summary=string.Join("\n",SyncSummary.Describe(receipt));
if(!summary.Contains("Personnages : 0 reçus")||!summary.Contains("aucune donnée lisible")||!summary.Contains("ancien inventaire conservé"))throw new Exception("Sync receipt hid a preserved or empty category.");
Console.WriteLine("Sync receipts explain empty scans, received counts and preserved inventory.");

var queue=System.IO.Path.Combine(System.IO.Path.GetTempPath(),"kamera-queue-"+Guid.NewGuid());System.IO.Directory.CreateDirectory(queue);
try
{
    var bad=System.IO.Path.Combine(queue,"a.json");var good=System.IO.Path.Combine(queue,"b.json");
    System.IO.File.WriteAllText(bad,"bad");System.IO.File.WriteAllText(good,"good");
    var delivered=0;
    await UploadQueue.Send(queue,payload=>{
        if(payload=="bad")throw new UploadFailure(400,"Invalid old scan");
        delivered++;return Task.FromResult(Newtonsoft.Json.Linq.JObject.Parse("{\"ok\":true}"));
    },(text,ok)=>{});
    if(delivered!=1||System.IO.File.Exists(good)||!System.IO.File.Exists(System.IO.Path.Combine(queue,"refused","a.json")))throw new Exception("A rejected old scan blocked a valid upload.");
    System.IO.File.WriteAllText(good,"retry");
    foreach(var code in new[]{401,429,503})
    {
        try{await UploadQueue.Send(queue,payload=>throw new UploadFailure(code,"Retry required"),(text,ok)=>{});throw new Exception("Transient/auth failures must stop the batch.");}catch(UploadFailure failure)when(failure.StatusCode==code){}
        if(!System.IO.File.Exists(good))throw new Exception("Pending scan was lost after an auth/network error.");
    }
    await UploadQueue.Send(queue,payload=>Task.FromResult(Newtonsoft.Json.Linq.JObject.Parse("{\"ok\":true,\"duplicate\":true}")),(text,ok)=>{});
    if(System.IO.File.Exists(good))throw new Exception("Acknowledged duplicate was not removed from the queue.");
}
finally{System.IO.Directory.Delete(queue,true);}
Console.WriteLine("Upload queue: rejected scans isolated; 401/429/503 preserved; acknowledged retries removed.");

var validRolls=new System.Collections.Generic.List<Artifact.SubStat>{new Artifact.SubStat{stat="critRate_",value=3.5m}};
var testArtifact=new Artifact("OceanHuedClam",5,0,"flower","hp",validRolls);
if(!testArtifact.HasValidSubStats())throw new Exception("A valid substat was rejected.");
foreach(var roll in new[]{new Artifact.SubStat{stat="",value=3.5m},new Artifact.SubStat{stat="critRate_",value=-1},new Artifact.SubStat{stat="bad",value=10}})
 if(new Artifact("OceanHuedClam",5,0,"flower","hp",new System.Collections.Generic.List<Artifact.SubStat>{roll}).HasValidSubStats())throw new Exception("Malformed OCR stat was accepted for export.");
foreach(var (rarity,stat,read,expected) in new[]{(5,"def",6m,16m),(5,"critDMG_",1.7m,11.7m),(5,"atk_",1.1m,11.1m),(5,"critDMG_",5.4m,5.4m),(4,"def",13m,13m),(3,"atk_",1.6m,1.6m),(5,"def",3m,3m)})
{
    var restored=Artifact.RestoreLostOne(rarity,new Artifact.SubStat{stat=stat,value=read});
    if(restored.value!=expected)throw new Exception($"Lost leading 1: {stat} {read} became {restored.value} instead of {expected}.");
    bool valid=new Artifact("OceanHuedClam",rarity,0,"flower","hp",new System.Collections.Generic.List<Artifact.SubStat>{restored}).HasValidSubStats();
    if(valid!=(expected!=3m))throw new Exception($"Impossible roll check failed for {stat} {expected}.");
}
Console.WriteLine("Substats: a lost leading 1 is restored, an impossible roll is rejected, 4-star and 3-star rolls are kept.");
var nested=new AggregateException(new ArgumentOutOfRangeException("index","line gap"));
string explained=OcrFailure.Describe(nested);
if(!explained.Contains("ArgumentOutOfRangeException")||!explained.Contains("line gap"))throw new Exception("OCR aggregate hid its actionable cause.");
Console.WriteLine("Artifact export rejects invalid keys/values; aggregate OCR errors retain the exact exception.");

var ownerParser=assembly.GetType("InventoryKamera.FrenchRecognition",true).GetMethod("ReadEquippedCharacter",nonPublic);
var reference=Newtonsoft.Json.Linq.JObject.Parse(System.IO.File.ReadAllText("InventoryKamera-FR/InventoryKamera/inventorylists/characters.json"));
Func<string,string> ownerLookup=name=>(string)reference[name]?["GOOD"];
string kokomi=(string)ownerParser.Invoke(null,new object[]{"Équipé par Sangonomiya Kokomi",ownerLookup});
if(kokomi!="SangonomiyaKokomi")throw new Exception("Real character reference did not resolve Kokomi.");
var linkedWeapon=new Weapon("PrototypeAmber",70,false,1,false,kokomi,1,4);
var linkedArtifact=new Artifact("OceanHuedClam",5,20,"flower","hp",validRolls,kokomi);
foreach(object item in new object[]{linkedWeapon,linkedArtifact})
 if((string)Newtonsoft.Json.Linq.JObject.FromObject(item)["location"]!="SangonomiyaKokomi")throw new Exception("Equipped owner was lost during GOOD serialization.");
Console.WriteLine("Real Kokomi reference resolves the French equipment label and remains in weapon/artifact GOOD location.");

string skirk=(string)ownerParser.Invoke(null,new object[]{"Équipé par Skirk",ownerLookup});
var skirkCirclet=new Artifact("FinaleOfTheDeepGalleries",5,20,"circlet","critRate_",validRolls,skirk,1,true);
if(skirk!="Skirk"||(string)Newtonsoft.Json.Linq.JObject.FromObject(skirkCirclet)["location"]!="Skirk")
 throw new Exception("The artifact1 Skirk owner was lost during French parsing or GOOD export.");
Console.WriteLine("Real artifact1 Skirk label resolves and remains in GOOD location.");

var updateRoot=System.IO.Path.Combine(System.IO.Path.GetTempPath(),"kamera-update-"+Guid.NewGuid());
try
{
    string P(params string[] parts)=>System.IO.Path.Combine(updateRoot,System.IO.Path.Combine(parts));
    void Put(string path,string text){System.IO.Directory.CreateDirectory(System.IO.Path.GetDirectoryName(path));System.IO.File.WriteAllText(path,text);}
    string Get(string path)=>System.IO.File.ReadAllText(path);
    Put(P("package","GenshinTracker","InventoryKamera.FR.exe"),"new");Put(P("package","GenshinTracker","data","list.json"),"new");Put(P("package","GenshinTracker","zz-added.txt"),"new");
    System.IO.Compression.ZipFile.CreateFromDirectory(P("package"),P("package.zip"));
    string hash=Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(System.IO.File.ReadAllBytes(P("package.zip")))).ToLowerInvariant();
    try{Updater.Extract(P("package.zip"),new string('0',64),P("refused"));throw new Exception("An update with a wrong SHA-256 was accepted.");}catch(System.IO.InvalidDataException){}
    if(System.IO.Directory.Exists(P("refused")))throw new Exception("A refused update was extracted.");
    string source=Updater.Extract(P("package.zip"),hash,P("files"));

    Put(P("app","InventoryKamera.FR.exe"),"old");Put(P("app","data","list.json"),"old");Put(P("app","logging","log.txt"),"mine");
    System.IO.Directory.CreateDirectory(P("app","zz-added.txt")); // a folder where a file must go: the last copy fails
    try{Updater.Apply(source,P("app"));throw new InvalidOperationException("A blocked update reported success.");}catch(Exception error)when(error is System.IO.IOException||error is UnauthorizedAccessException){}
    if(Get(P("app","InventoryKamera.FR.exe"))!="old"||Get(P("app","data","list.json"))!="old")throw new Exception("A failed update did not restore the old version.");
    System.IO.Directory.Delete(P("app","zz-added.txt"));
    Updater.Apply(source,P("app"));
    if(Get(P("app","InventoryKamera.FR.exe"))!="new"||Get(P("app","data","list.json"))!="new"||Get(P("app","zz-added.txt"))!="new"||Get(P("app","logging","log.txt"))!="mine"||System.IO.Directory.Exists(P("app","update-backup")))
        throw new Exception("The update did not replace the program files or touched the user's files.");
}
finally{if(System.IO.Directory.Exists(updateRoot))System.IO.Directory.Delete(updateRoot,true);}
Console.WriteLine("Update: wrong SHA-256 refused, failed copy restored, program files replaced, user files kept.");

var captureRoot=System.IO.Path.Combine(System.IO.Path.GetTempPath(),"kamera-captures-"+Guid.NewGuid());
try
{
    string C(params string[] parts)=>System.IO.Path.Combine(captureRoot,System.IO.Path.Combine(parts));
    void Capture(string path,int size,DateTime at){System.IO.Directory.CreateDirectory(System.IO.Path.GetDirectoryName(path));var data=new byte[size];new Random(size).NextBytes(data);System.IO.File.WriteAllBytes(path,data);System.IO.File.SetLastWriteTime(path,at);}
    var began=DateTime.Now.AddMinutes(-5);
    Capture(C("logging","weapons","weapon1","card.png"),3000,DateTime.Now);Capture(C("logging","ocr-errors","weapon-1","card.png"),2000,DateTime.Now);
    Capture(C("logging","ocr-errors","weapon-9","card.png"),2000,began.AddDays(-1));Capture(C("logging","profile_1_2.png"),2000,DateTime.Now);
    var texts=new System.Collections.Generic.Dictionary<string,string>{["infos.txt"]="Kamera"};
    long free=long.MaxValue;
    if(CaptureUpload.Pack(C("logging"),C("all.zip"),began,texts,CaptureLimit(100),free)!=2)throw new Exception("The diagnostic must hold this scan's captures only, without the profile.");
    using(var archive=System.IO.Compression.ZipFile.OpenRead(C("all.zip")))
        if(archive.GetEntry("infos.txt")==null||archive.GetEntry("weapons/weapon1/card.png")?.Length!=3000||archive.Entries.Count!=3)throw new Exception("Unexpected diagnostic content.");
    if(CaptureUpload.Pack(C("logging"),C("report.zip"),DateTime.MinValue,texts,CaptureLimit(100),free)!=3)throw new Exception("A bug report must hold every capture kept, without the profile.");
    if(CaptureUpload.Pack(C("logging"),C("cut.zip"),began,texts,1024*1024+3000,free)!=1)throw new Exception("The size limit was ignored.");
    using(var archive=System.IO.Compression.ZipFile.OpenRead(C("cut.zip")))if(archive.GetEntry("ocr-errors/weapon-1/card.png")==null)throw new Exception("Failed pieces must come first.");
    try{CaptureUpload.Pack(C("logging"),C("full.zip"),began,texts,CaptureLimit(100),10);throw new Exception("A full disk was ignored.");}catch(System.IO.IOException){}

    void Log(string path,string text){System.IO.Directory.CreateDirectory(System.IO.Path.GetDirectoryName(path));System.IO.File.WriteAllText(path,text);}
    Log(C("logging","InventoryKamera.debug.log"),"now");Log(C("logging","archives","InventoryKamera.20261231140000.debug.log"),"scan before the restart");Log(C("logging","archives","captures_1","notes.txt"),"no");
    var readLogs=assembly.GetType("InventoryKamera.Diagnostics",true).GetMethod("Logs",nonPublic);
    var earlier=(System.Collections.Generic.Dictionary<string,string>)readLogs.Invoke(null,new object[]{C("logging"),7,true});
    if(earlier.Count!=2||earlier["InventoryKamera.debug.log"]!="now"||earlier["archives/InventoryKamera.20261231140000.debug.log"]!="restart")throw new Exception("A bug report must hold the logs of earlier sessions, cut to the limit.");
    if(((System.Collections.Generic.Dictionary<string,string>)readLogs.Invoke(null,new object[]{C("logging"),7,false})).Count!=1)throw new Exception("A diagnostic must hold this session's log only.");

    var sent=new System.IO.MemoryStream();bool cut=true;var original=System.IO.File.ReadAllBytes(C("all.zip"));int percent=0;
    Task<Newtonsoft.Json.Linq.JObject> Site(string method,string path,object body,System.Threading.CancellationToken token)
    {
        if(body is byte[] piece)
        {
            if(!path.EndsWith("offset="+sent.Length))throw new Exception("A piece was sent at the wrong place.");
            if(sent.Length>0&&cut){cut=false;throw new System.IO.IOException("network");}
            sent.Write(piece,0,piece.Length);
        }
        return Task.FromResult(new Newtonsoft.Json.Linq.JObject{["received"]=sent.Length,["chunk"]=1000,["done"]=sent.Length==original.Length});
    }
    var note=new Newtonsoft.Json.Linq.JObject{["id"]="x",["size"]=original.Length};
    try{await CaptureUpload.Send(C("all.zip"),note,Site,p=>percent=p,default);throw new Exception("The cut was not reported.");}catch(System.IO.IOException){}
    await CaptureUpload.Send(C("all.zip"),note,Site,p=>percent=p,default);
    if(percent!=100||!System.Linq.Enumerable.SequenceEqual(sent.ToArray(),original))throw new Exception("A resumed upload does not match the file.");
}
finally{if(System.IO.Directory.Exists(captureRoot))System.IO.Directory.Delete(captureRoot,true);}
static long CaptureLimit(int megabytes)=>megabytes*1024L*1024;
Console.WriteLine("Diagnostic captures: this scan only, profile left out, failed pieces first, limit and free space respected, cut upload resumed intact.");
